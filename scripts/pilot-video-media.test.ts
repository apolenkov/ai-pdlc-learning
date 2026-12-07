import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs, { type ReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { createServer, get, type Server } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import { media } from './pilot-video-media.ts';

// A sparse file: far more than the socket buffers of both sides hold, so the player always leaves
// while most of the file is unread, and creating it costs nothing.
const bigSize = 256 * 1024 * 1024;

/** A scratch site; its directory goes away with the test, whether the test passes or fails. */
const site = async (t: test.TestContext): Promise<string> => {
  const base = await mkdtemp(join(tmpdir(), 'pilot-video-media-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, 'site');
  await mkdir(root);
  // A real film next to the root: a request must not reach it.
  await writeFile(join(base, 'outside.mp4'), Buffer.from('secret'));
  await writeFile(join(root, 'film.mp4'), Buffer.from('0123456789'));
  await writeFile(join(root, 'film.txt'), 'not a film');
  await writeFile(join(root, 'big.mp4'), '');
  await truncate(join(root, 'big.mp4'), bigSize);
  return root;
};

const portOf = (server: Server): number => {
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return address.port;
};

/** A server that answers every request with the media handler of the pilot preview. */
const listen = async (t: test.TestContext, root: string): Promise<string> => {
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    media(root, path, request, response).catch((error: unknown) =>
      response.destroy(error instanceof Error ? error : new Error(String(error))),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${portOf(server)}`;
};

/** Count and keep the files the handler opens; media imports createReadStream by name. */
const spyOnOpenedFiles = (t: test.TestContext, replacement?: () => ReadStream) => {
  const original = fs.createReadStream;
  const spy = mock.method(
    fs,
    'createReadStream',
    replacement ? replacement : (...args: Parameters<typeof original>) => original(...args),
  );
  syncBuiltinESMExports();
  t.after(() => {
    spy.mock.restore();
    syncBuiltinESMExports();
  });
  return spy;
};

await test('a film is served whole, by byte range, and a HEAD request does not open the file', async (t) => {
  const origin = await listen(t, await site(t));
  const opened = spyOnOpenedFiles(t);

  const head = await fetch(`${origin}/film.mp4`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(head.headers.get('content-type'), 'video/mp4');
  assert.equal(await head.text(), '');
  assert.equal(opened.mock.callCount(), 0, 'HEAD opened the file');

  const whole = await fetch(`${origin}/film.mp4`);
  assert.equal(whole.status, 200);
  assert.equal(await whole.text(), '0123456789');

  const part = await fetch(`${origin}/film.mp4`, { headers: { range: 'bytes=2-4' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await part.text(), '234');

  const suffix = await fetch(`${origin}/film.mp4`, { headers: { range: 'bytes=-3' } });
  assert.equal(suffix.status, 206);
  assert.equal(await suffix.text(), '789');

  const open = await fetch(`${origin}/film.mp4`, { headers: { range: 'bytes=7-' } });
  assert.equal(open.status, 206);
  assert.equal(await open.text(), '789');

  const outside = await fetch(`${origin}/film.mp4`, { headers: { range: 'bytes=20-' } });
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */10');
});

await test('only known media types inside the root are served, and nothing outside it', async (t) => {
  const origin = await listen(t, await site(t));
  // %2F stays in one path segment, so the URL parser does not fold the dots away.
  for (const path of ['/film.txt', '/missing.mp4', '/..%2Foutside.mp4']) {
    assert.equal((await fetch(`${origin}${path}`)).status, 404, path);
  }
});

await test(
  'the file is closed when the player drops the connection before the end',
  { timeout: 5000 },
  async (t) => {
    const origin = await listen(t, await site(t));
    const opened = spyOnOpenedFiles(t);
    const request = get(`${origin}/big.mp4`, (response) => {
      // The first bytes arrived, then the player gives up, as a video element does when it seeks.
      response.once('data', () => request.destroy());
    });
    request.on('error', () => undefined);
    await once(request, 'close');
    const stream = opened.mock.calls[0]?.result;
    assert.ok(stream, 'the server opened the file');
    // The test fails by its timeout when the file is never closed.
    if (!stream.closed)
      await new Promise<void>((resolveClosed) => stream.once('close', () => resolveClosed()));
    assert.equal(stream.destroyed, true);
    // The player left at the start. A file that was sent to the end would close by itself, with or
    // without the fix, and the test would prove nothing.
    assert.ok(stream.bytesRead < bigSize, 'the whole file was read before the player left');
  },
);

await test(
  'a read error after the headers ends the connection instead of hanging it',
  { timeout: 5000 },
  async (t) => {
    const root = await site(t);
    const origin = await listen(t, root);
    // The file passes the size check and then cannot be read.
    const original = fs.createReadStream;
    spyOnOpenedFiles(t, () => original(join(root, 'gone.mp4')));
    const outcome = await new Promise<string>((resolveOutcome) => {
      const request = get(`${origin}/film.mp4`, (response) => {
        response.resume();
        response.on('error', () => resolveOutcome('aborted'));
        response.on('close', () => resolveOutcome(response.complete ? 'complete' : 'aborted'));
      });
      request.on('error', () => resolveOutcome('aborted'));
    });
    assert.equal(outcome, 'aborted');
  },
);
