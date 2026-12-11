import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs, { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, get, type Server, type ServerResponse } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';

import { PUBLIC_BASE_PATH } from './bilingual-locales.ts';
import { parseRange, resolveRequest, send, startPreview } from './preview-pages.ts';

const site = await mkdtemp(join(tmpdir(), 'preview-pages-'));
await mkdir(join(site, 'en'), { recursive: true });
await writeFile(join(site, 'index.html'), '<!doctype html><title>root</title>');
await writeFile(join(site, 'en/index.html'), '<!doctype html><title>en</title>');
await writeFile(join(site, 'en/film.mp4'), Buffer.from('0123456789'));
await writeFile(join(site, 'en/film.vtt'), 'WEBVTT\n');
await writeFile(join(site, 'en/big.bin'), Buffer.alloc(8 * 1024 * 1024));

await test('the preview serves the site under the GitHub Pages base path and from the root', () => {
  const base = PUBLIC_BASE_PATH;
  assert.equal(
    resolveRequest(site, '/ai-pdlc-learning-site/en/', base),
    join(site, 'en/index.html'),
  );
  assert.equal(resolveRequest(site, '/en/', base), join(site, 'en/index.html'));
  assert.equal(resolveRequest(site, '/ai-pdlc-learning-site', base), join(site, 'index.html'));
  assert.equal(resolveRequest(site, '/ai-pdlc-learning-site/', base), join(site, 'index.html'));
  assert.equal(
    resolveRequest(site, '/ai-pdlc-learning-site-x/', base),
    join(site, 'ai-pdlc-learning-site-x/index.html'),
  );
  assert.equal(resolveRequest(site, '/ai-pdlc-learning-site/../../etc/passwd', base), undefined);
  assert.equal(resolveRequest(site, '/%2e%2e/secret', base), undefined);
  // Without a base path the prefix is an ordinary folder: tests build the site into it.
  assert.equal(
    resolveRequest(site, '/ai-pdlc-learning-site/en/'),
    join(site, 'ai-pdlc-learning-site/en/index.html'),
  );
});

await test('one byte range is parsed; a range outside the file is unsatisfiable; any other header is ignored', () => {
  assert.deepEqual(parseRange('bytes=2-4', 10), { start: 2, end: 4 });
  assert.deepEqual(parseRange('bytes=7-', 10), { start: 7, end: 9 });
  assert.deepEqual(parseRange('bytes=-3', 10), { start: 7, end: 9 });
  assert.deepEqual(parseRange('bytes=8-99', 10), { start: 8, end: 9 });
  assert.equal(parseRange(undefined, 10), undefined);
  assert.equal(parseRange('bytes=10-', 10), 'unsatisfiable');
  assert.equal(parseRange('bytes=-0', 10), 'unsatisfiable');
  assert.equal(parseRange('bytes=-3', 0), 'unsatisfiable');
  assert.equal(parseRange('bytes=-', 10), undefined);
  assert.equal(parseRange('bytes=5-2', 10), undefined);
  assert.equal(parseRange('bytes=0-1,4-5', 10), undefined);
  assert.equal(parseRange('items=0-1', 10), undefined);
});

await test('the preview answers with types, lengths and byte ranges a video player needs', async (t) => {
  const server = startPreview(site, 0, PUBLIC_BASE_PATH);
  await new Promise<void>((resolveListening) => server.once('listening', resolveListening));
  t.after(async () => {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;

  const page = await fetch(`${origin}/ai-pdlc-learning-site/en/`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.match(await page.text(), /<title>en<\/title>/u);

  const whole = await fetch(`${origin}/ai-pdlc-learning-site/en/film.mp4`);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  assert.equal(whole.headers.get('content-length'), '10');
  assert.equal(await whole.text(), '0123456789');

  const part = await fetch(`${origin}/ai-pdlc-learning-site/en/film.mp4`, {
    headers: { range: 'bytes=2-4' },
  });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await part.text(), '234');

  const outside = await fetch(`${origin}/en/film.mp4`, { headers: { range: 'bytes=20-' } });
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */10');
  await outside.arrayBuffer();

  // Several ranges are not served: the player gets the whole file, as from a server without ranges.
  const several = await fetch(`${origin}/en/film.mp4`, { headers: { range: 'bytes=0-1,4-5' } });
  assert.equal(several.status, 200);
  assert.equal(await several.text(), '0123456789');

  // Range is defined for GET only: a HEAD request with it gets the headers of the whole file.
  const head = await fetch(`${origin}/en/film.mp4`, {
    method: 'HEAD',
    headers: { range: 'bytes=2-4' },
  });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(await head.text(), '');

  const captions = await fetch(`${origin}/en/film.vtt`);
  assert.equal(captions.headers.get('content-type'), 'text/vtt; charset=utf-8');
  await captions.arrayBuffer();

  const missing = await fetch(`${origin}/ai-pdlc-learning-site/en/none.html`);
  assert.equal(missing.status, 404);
  await missing.arrayBuffer();
});

const portOf = (server: Server): number => {
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return address.port;
};

/** A promise and the function that settles it, for a step that another part of the test waits for. */
const deferred = <T>(): { promise: Promise<T>; resolve: (value: T) => void } => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

/** A server that answers every request with `handle`; resolves to its origin. */
const listen = async (
  t: test.TestContext,
  handle: (response: ServerResponse) => void,
): Promise<string> => {
  const server = createServer((_request, response) => handle(response));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${portOf(server)}/`;
};

await test(
  'the file is closed when the client drops the connection before the end',
  { timeout: 5000 },
  async (t) => {
    let stream: ReadStream | undefined;
    const origin = await listen(t, (response) => {
      stream = createReadStream(join(site, 'en/big.bin'));
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      send(stream, response);
    });
    const request = get(origin, (response) => {
      // The first bytes arrived, then the player gives up, as a video element does after the header.
      response.once('data', () => request.destroy());
    });
    request.on('error', () => undefined);
    await new Promise<void>((resolveClosed) => request.once('close', () => resolveClosed()));
    const opened = stream;
    assert.ok(opened, 'the server opened the file');
    // The test fails by its timeout when the file is never closed.
    if (!opened.closed)
      await new Promise<void>((resolveClosed) => opened.once('close', () => resolveClosed()));
    assert.equal(opened.destroyed, true);
  },
);

for (const name of ['big.bin', 'missing.bin']) {
  await test(
    `the file ${name} is closed when the client is already gone when it is handed over`,
    { timeout: 5000 },
    async (t) => {
      // No timer: the client leaves when the server has the request, and the server opens the file
      // only after it saw the connection close. A file that does not open must not end the process
      // with an unhandled error either.
      const arrived = deferred<void>();
      const handedOver = deferred<ReadStream>();
      const origin = await listen(t, (response) => {
        response.once('close', () => {
          const stream = createReadStream(join(site, 'en', name));
          send(stream, response);
          handedOver.resolve(stream);
        });
        arrived.resolve();
      });
      const request = get(origin);
      request.on('error', () => undefined);
      await arrived.promise;
      request.destroy();
      const opened = await handedOver.promise;
      if (!opened.closed)
        await new Promise<void>((resolveClosed) => opened.once('close', () => resolveClosed()));
      assert.equal(opened.destroyed, true);
    },
  );
}

await test(
  'a read error after the headers ends the connection instead of hanging it',
  { timeout: 5000 },
  async (t) => {
    const origin = await listen(t, (response) => {
      response.writeHead(200, { 'content-length': 10 });
      send(createReadStream(join(site, 'en/missing.mp4')), response);
    });
    const outcome = await new Promise<string>((resolveOutcome) => {
      const request = get(origin, (response) => {
        response.resume();
        response.on('error', () => resolveOutcome('aborted'));
        response.on('close', () => resolveOutcome(response.complete ? 'complete' : 'aborted'));
      });
      request.on('error', () => resolveOutcome('aborted'));
    });
    assert.equal(outcome, 'aborted');
  },
);

await test('a HEAD request is answered without opening the file', async (t) => {
  const server = startPreview(site, 0, PUBLIC_BASE_PATH);
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const origin = `http://127.0.0.1:${portOf(server)}`;
  // preview-pages.ts imports createReadStream by name; syncBuiltinESMExports passes the spy to it.
  const opened = mock.method(fs, 'createReadStream');
  syncBuiltinESMExports();
  t.after(() => {
    opened.mock.restore();
    syncBuiltinESMExports();
  });

  const head = await fetch(`${origin}/en/film.mp4`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(head.headers.get('content-type'), 'video/mp4');
  assert.equal(await head.text(), '');
  assert.equal(opened.mock.callCount(), 0, 'HEAD opened the file');

  const get = await fetch(`${origin}/en/film.mp4`);
  assert.equal(await get.text(), '0123456789');
  assert.equal(opened.mock.callCount(), 1, 'GET opens the file, so the spy sees the calls');
});

await rm(site, { recursive: true, force: true });
