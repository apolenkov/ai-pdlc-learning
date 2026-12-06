import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { PUBLIC_BASE_PATH } from './bilingual-locales.ts';
import { parseRange, resolveRequest, startPreview } from './preview-pages.ts';

const site = await mkdtemp(join(tmpdir(), 'preview-pages-'));
await mkdir(join(site, 'en'), { recursive: true });
await writeFile(join(site, 'index.html'), '<!doctype html><title>root</title>');
await writeFile(join(site, 'en/index.html'), '<!doctype html><title>en</title>');
await writeFile(join(site, 'en/film.mp4'), Buffer.from('0123456789'));
await writeFile(join(site, 'en/film.vtt'), 'WEBVTT\n');

await test('the preview serves the site under the GitHub Pages base path and from the root', () => {
  const base = PUBLIC_BASE_PATH;
  assert.equal(resolveRequest(site, '/ai-pdlc-learning/en/', base), join(site, 'en/index.html'));
  assert.equal(resolveRequest(site, '/en/', base), join(site, 'en/index.html'));
  assert.equal(resolveRequest(site, '/ai-pdlc-learning', base), join(site, 'index.html'));
  assert.equal(resolveRequest(site, '/ai-pdlc-learning/', base), join(site, 'index.html'));
  assert.equal(
    resolveRequest(site, '/ai-pdlc-learning-x/', base),
    join(site, 'ai-pdlc-learning-x/index.html'),
  );
  assert.equal(resolveRequest(site, '/ai-pdlc-learning/../../etc/passwd', base), undefined);
  assert.equal(resolveRequest(site, '/%2e%2e/secret', base), undefined);
  // Without a base path the prefix is an ordinary folder: tests build the site into it.
  assert.equal(
    resolveRequest(site, '/ai-pdlc-learning/en/'),
    join(site, 'ai-pdlc-learning/en/index.html'),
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
    await rm(site, { recursive: true, force: true });
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;

  const page = await fetch(`${origin}/ai-pdlc-learning/en/`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.match(await page.text(), /<title>en<\/title>/u);

  const whole = await fetch(`${origin}/ai-pdlc-learning/en/film.mp4`);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  assert.equal(whole.headers.get('content-length'), '10');
  assert.equal(await whole.text(), '0123456789');

  const part = await fetch(`${origin}/ai-pdlc-learning/en/film.mp4`, {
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

  const captions = await fetch(`${origin}/en/film.vtt`);
  assert.equal(captions.headers.get('content-type'), 'text/vtt; charset=utf-8');
  await captions.arrayBuffer();

  const missing = await fetch(`${origin}/ai-pdlc-learning/en/none.html`);
  assert.equal(missing.status, 404);
  await missing.arrayBuffer();
});
