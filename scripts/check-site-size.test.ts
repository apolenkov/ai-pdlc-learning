import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  PAGES_LIMIT_BYTES,
  PAGES_WARNING_BYTES,
  checkSiteSize,
  siteSizeWarning,
} from './check-course-film-pages.ts';

const makeSite = async (t: test.TestContext): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'site-size-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'media'), { recursive: true });
  await writeFile(join(root, 'index.html'), 'a'.repeat(600));
  await writeFile(join(root, 'media/film.mp4'), Buffer.alloc(400));
  return root;
};

await test('the warning starts above 950 MB and the limit stays at 1 GB', () => {
  assert.equal(PAGES_WARNING_BYTES, 950_000_000);
  assert.equal(PAGES_LIMIT_BYTES, 1_000_000_000);
  assert.equal(siteSizeWarning(835_000_000), undefined);
  assert.equal(siteSizeWarning(PAGES_WARNING_BYTES), undefined);
  const warning = siteSizeWarning(PAGES_WARNING_BYTES + 1);
  assert.match(warning ?? '', /^::warning title=GitHub Pages size::/u);
  assert.match(warning ?? '', /dist\/site is 950\.0 MB, above the 950\.0 MB warning threshold/u);
  assert.match(warning ?? '', /at most 1000\.0 MB\.\n$/u);
});

await test('a site below the threshold prints its size without a warning', async (t) => {
  const site = await makeSite(t);
  const lines: string[] = [];
  assert.equal(await checkSiteSize(site, { write: (text) => lines.push(text) }), 1000);
  assert.deepEqual(lines, ['dist/site bytes: 1000 (0.0 MB)\n']);
});

await test('a site above the threshold warns and still passes', async (t) => {
  const site = await makeSite(t);
  const lines: string[] = [];
  assert.equal(await checkSiteSize(site, { warnAt: 999, write: (text) => lines.push(text) }), 1000);
  assert.equal(lines.length, 2);
  assert.match(lines[1] ?? '', /^::warning title=GitHub Pages size::/u);
});

await test('a site over the limit fails', async (t) => {
  const site = await makeSite(t);
  await assert.rejects(
    checkSiteSize(site, { limit: 999, write: () => undefined }),
    /Pages artifact exceeds 1 GB: 1000 bytes/u,
  );
});
