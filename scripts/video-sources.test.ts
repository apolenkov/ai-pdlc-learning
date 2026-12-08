import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  access,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

import { mediaUrl } from './media-release.ts';
import { readSourcesManifest, sha256, sourcesManifestPath } from './video-manifest.ts';
import type { SourcesManifest } from './video-manifest.ts';
import { fetchSources, retireStaleRequestIds } from './fetch-guide-video.ts';
import { formatSourcesManifest, packFilmSources } from './pack-film-sources.ts';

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

// Synthetic fetch-source regressions authored by DeepSeek.
const FILM = 'block-i1';
const assetsOf = (root: string): string => resolve(root, 'video', FILM, 'film/assets');
const manifestOf = (root: string): string => resolve(root, 'video', FILM, 'sources-manifest.json');
const filmOf = (root: string): string => resolve(root, 'video', FILM);
const backupOf = (root: string, path: string, bytes: Buffer): string =>
  `${resolve(assetsOf(root), path)}.local-${sha256(bytes).slice(0, 12)}`;

const tarEntries = (archive: string): string[] => {
  const listed = spawnSync('tar', ['-tf', archive], { encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr);
  return listed.stdout.split('\n').filter(Boolean).sort();
};

const manifestFor = (
  files: SourcesManifest['files'],
  excluded: SourcesManifest['excluded'] = [],
): SourcesManifest => {
  const digest = sha256(Buffer.from('archive'));
  return {
    file: `${FILM}-sources.tar`,
    sha256: digest,
    size: 1,
    url: `https://example.invalid/${digest.slice(0, 12)}`,
    version: digest.slice(0, 12),
    files,
    excluded,
  };
};

const writeManifest = async (root: string, manifest: SourcesManifest): Promise<void> => {
  await mkdir(filmOf(root), { recursive: true });
  await writeFile(manifestOf(root), formatSourcesManifest(manifest));
};

const makeFilm = async (): Promise<string> => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  const assets = assetsOf(root);
  await mkdir(resolve(assets, 'vo-v3/raw'), { recursive: true });
  await mkdir(resolve(assets, 'vo'), { recursive: true });
  await writeFile(resolve(assets, 'vo-v3/raw/block-1.mp3'), Buffer.from('first take'));
  await writeFile(resolve(assets, 'vo/block-2.mp3'), Buffer.from('second take'));
  await writeFile(resolve(assets, 'vo/block-2.alignment.json'), '{}');
  await writeFile(resolve(assets, 'vo/.hidden.mp3'), 'hidden');
  await writeFile(resolve(assets, 'vo/block-2.mp3.local-0123456789ab'), 'backup');
  return root;
};

const cleanup = async (root: string): Promise<void> => {
  await rm(root, { recursive: true, force: true });
};

const downloadLocal =
  (archive: string) =>
  async (_url: string, part: string): Promise<void> => {
    await copyFile(archive, part);
  };

const makeArchive = async (
  root: string,
  entries: readonly { readonly name: string; readonly bytes: Buffer }[],
  preservePaths = false,
): Promise<string> => {
  const staging = resolve(root, 'archive-staging');
  const archive = resolve(root, 'sources.tar');
  for (const entry of entries) {
    const path = resolve(staging, entry.name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, entry.bytes);
  }
  const created = spawnSync(
    'tar',
    [
      '-cf',
      archive,
      ...(preservePaths ? ['-P'] : []),
      '-C',
      staging,
      ...entries.map((entry) => entry.name),
    ],
    { encoding: 'utf8' },
  );
  assert.equal(created.status, 0, created.stderr);
  return archive;
};

const manifestForArchive = async (
  archive: string,
  files: SourcesManifest['files'],
): Promise<SourcesManifest> => {
  const bytes = await readFile(archive);
  const digest = sha256(bytes);
  return {
    file: 'sources.tar',
    sha256: digest,
    size: bytes.byteLength,
    url: 'https://example.invalid/sources.tar',
    version: digest.slice(0, 12),
    files,
    excluded: [],
  };
};

await test('fetchSources accepts a single leading ./ in tar entries', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  try {
    const bytes = Buffer.from('normalized tar entry');
    const archive = await makeArchive(root, [{ name: './vo/audio.mp3', bytes }]);
    assert.deepEqual(tarEntries(archive), ['./vo/audio.mp3']);
    await writeManifest(
      root,
      await manifestForArchive(archive, [{ path: './vo/audio.mp3', sha256: sha256(bytes) }]),
    );
    assert.match(await readFile(manifestOf(root), 'utf8'), /"path"\s*:\s*"\.\/vo\/audio\.mp3"/u);
    const result = await fetchSources(root, downloadLocal(archive), FILM);
    assert.equal(result, 'fetched');
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'vo/audio.mp3')), bytes);
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources rejects a ../ tar entry and installs nothing', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  try {
    const bytes = Buffer.from('normalized tar entry');
    const archive = await makeArchive(
      root,
      [
        { name: './vo/audio.mp3', bytes },
        { name: '../evil.mp3', bytes: Buffer.from('outside the archive root') },
      ],
      true,
    );
    const entries = tarEntries(archive);
    assert.ok(entries.includes('./vo/audio.mp3'));
    assert.ok(entries.includes('../evil.mp3'));
    await writeManifest(
      root,
      await manifestForArchive(archive, [{ path: './vo/audio.mp3', sha256: sha256(bytes) }]),
    );
    const result = await fetchSources(root, downloadLocal(archive), FILM);
    assert.equal(result, 'skipped');
    await assert.rejects(readFile(resolve(assetsOf(root), 'vo/audio.mp3')), { code: 'ENOENT' });
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources skips audio when a different .local backup already exists', async () => {
  const root = await makeFilm();
  try {
    const packed = await packFilmSources(root, FILM);
    const target = resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3');
    const local = Buffer.from('changed local take');
    const existingBackup = Buffer.from('earlier local take');
    await writeFile(target, local);
    const backup = backupOf(root, 'vo-v3/raw/block-1.mp3', local);
    await writeFile(backup, existingBackup);

    let downloads = 0;
    const download = downloadLocal(packed.archive);
    const result = await fetchSources(
      root,
      async (url, part) => {
        downloads += 1;
        await download(url, part);
      },
      FILM,
    );

    assert.equal(result, 'skipped');
    assert.equal(downloads, 0);
    assert.deepEqual(await readFile(target), local);
    assert.deepEqual(await readFile(backup), existingBackup);
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources keeps a manifest-listed request id with a ./ path', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  try {
    const assets = assetsOf(root);
    await mkdir(resolve(assets, 'vo'), { recursive: true });
    const audio = Buffer.from('manifest audio');
    const sidecar = Buffer.from('{"alignment":true}');
    await writeFile(resolve(assets, 'vo/block-1.mp3'), audio);
    await writeFile(resolve(assets, 'vo/block-1.request-id'), sidecar);
    await writeManifest(
      root,
      manifestFor([
        { path: 'vo/block-1.mp3', sha256: sha256(audio) },
        { path: './vo/block-1.request-id', sha256: sha256(sidecar) },
      ]),
    );
    let downloads = 0;
    const result = await fetchSources(
      root,
      () => {
        downloads += 1;
        return Promise.reject(new Error('download must not run'));
      },
      FILM,
    );
    assert.equal(result, 'present');
    assert.equal(downloads, 0);
    assert.deepEqual(await readFile(resolve(assets, 'vo/block-1.request-id')), sidecar);
    await assert.rejects(readFile(backupOf(root, 'vo/block-1.request-id', sidecar)), /ENOENT/u);
  } finally {
    await cleanup(root);
  }
});

await test('an empty sources manifest skips and leaves stale request ids unchanged', async () => {
  const root = await makeFilm();
  try {
    const stale = Buffer.from('stale empty manifest');
    const stalePath = resolve(assetsOf(root), 'block-3.request-id');
    await writeFile(stalePath, stale);
    await writeManifest(root, manifestFor([]));
    let downloads = 0;
    const result = await fetchSources(
      root,
      () => {
        downloads += 1;
        return Promise.reject(new Error('download must not run'));
      },
      FILM,
    );
    assert.equal(result, 'skipped');
    assert.equal(downloads, 0);
    assert.deepEqual(await readFile(stalePath), stale);
    await assert.rejects(readFile(backupOf(root, 'block-3.request-id', stale)), /ENOENT/u);
  } finally {
    await cleanup(root);
  }
});

// The rollback regression uses a synthetic rename failure.
const write = async (path: string, data: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
};

const withRoot = async (run: (root: string) => Promise<void>): Promise<void> => {
  const root = await mkdtemp(join(tmpdir(), 'fetch-guide-video-'));
  try {
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};

await test('retirement rolls back a partial move of stale sidecars', () =>
  withRoot(async (root) => {
    const target = resolve(root, 'assets');
    const first = resolve(target, 'block-1.request-id');
    const second = resolve(target, 'block-2.request-id');
    await write(first, 'first bytes');
    await write(second, 'second bytes');
    let moves = 0;
    const failingRename = async (from: string, to: string): Promise<void> => {
      moves += 1;
      if (moves === 2) throw new Error('synthetic rename failure');
      await rename(from, to);
    };

    await assert.rejects(
      retireStaleRequestIds(target, new Set(), failingRename),
      /synthetic rename failure/u,
    );

    assert.equal(await readFile(first, 'utf8'), 'first bytes');
    assert.equal(await readFile(second, 'utf8'), 'second bytes');
    assert.deepEqual((await readdir(target)).sort(), ['block-1.request-id', 'block-2.request-id']);
  }));
