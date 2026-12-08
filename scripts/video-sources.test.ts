import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

import { mediaUrl } from './media-release.ts';
import { readSourcesManifest, sourcesManifestPath } from './video-manifest.ts';

const ROOT = resolve(import.meta.dirname, '..');
// A run from a hook must read this repository, not the one named by the hook's environment.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);

await test('the voice-over of every film stays out of Git, only the alignment texts are tracked', () => {
  const tracked = execFileSync('git', ['ls-files', '-z', '--', 'video/*/film/assets/vo*'], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((file) => file && !file.endsWith('.alignment.json'));
  assert.deepEqual(tracked, []);
});

await test('each published sources archive is named by its content in the media release', async () => {
  let published = 0;
  for (const block of await readdir(resolve(ROOT, 'video'))) {
    const exists = await access(resolve(ROOT, sourcesManifestPath(block))).then(
      () => true,
      () => false,
    );
    if (!exists) continue;
    const manifest = await readSourcesManifest(ROOT, block);
    assert.equal(manifest.version, manifest.sha256.slice(0, 12), block);
    assert.ok(manifest.files.length > 0, block);
    if (manifest.url === undefined) continue;
    published += 1;
    assert.equal(manifest.url, mediaUrl(manifest.file, manifest.sha256), block);
  }
  // 30 films moved together with this test, block-map before them.
  assert.ok(published >= 31, `${published} published archives`);
});
