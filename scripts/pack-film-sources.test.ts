import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { assertSourcesRestored, missingSources } from '../video/sources-restored.mjs';
import { fetchSources } from './fetch-guide-video.ts';
import { formatSourcesManifest, packFilmSources } from './pack-film-sources.ts';
import { sha256 } from './video-manifest.ts';
import type { SourcesManifest } from './video-manifest.ts';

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

await test('pack, then fetchSources restores the same bytes', async () => {
  const root = await makeFilm();
  try {
    const packed = await packFilmSources(root, FILM);
    assert.deepEqual(
      packed.manifest.files.map((file) => file.path),
      ['vo-v3/raw/block-1.mp3', 'vo/block-2.mp3'],
    );
    const first = await readFile(resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3'));
    const second = await readFile(resolve(assetsOf(root), 'vo/block-2.mp3'));
    await rm(assetsOf(root), { recursive: true, force: true });
    const result = await fetchSources(root, downloadLocal(packed.archive), FILM);
    assert.equal(result, 'fetched');
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3')), first);
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'vo/block-2.mp3')), second);
  } finally {
    await cleanup(root);
  }
});

await test('pack fails when a file from the existing manifest is missing', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  try {
    const assets = assetsOf(root);
    await mkdir(resolve(assets, 'vo'), { recursive: true });
    await writeFile(resolve(assets, 'vo/keep.mp3'), Buffer.from('keep'));
    await writeManifest(
      root,
      manifestFor([{ path: 'vo/gone.mp3', sha256: sha256(Buffer.from('gone')) }]),
    );
    await assert.rejects(packFilmSources(root, FILM), /vo\/gone\.mp3/u);
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources keeps a differing local file as .local-…', async () => {
  const root = await makeFilm();
  try {
    const packed = await packFilmSources(root, FILM);
    const target = resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3');
    const local = Buffer.from('new local take');
    await writeFile(target, local);
    const result = await fetchSources(root, downloadLocal(packed.archive), FILM);
    assert.equal(result, 'fetched');
    const kept = `${target}.local-${sha256(local).slice(0, 12)}`;
    assert.deepEqual(await readFile(kept), local);
    assert.deepEqual(await readFile(target), Buffer.from('first take'));
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources retires stale request ids after restoring sources', async () => {
  const root = await makeFilm();
  try {
    const sidecar = Buffer.from('{"alignment":true}');
    const requestId = Buffer.from('request-1');
    await writeFile(resolve(assetsOf(root), 'block-1.alignment.json'), sidecar);
    await writeFile(resolve(assetsOf(root), 'block-1.request-id'), requestId);
    await writeManifest(
      root,
      manifestFor([
        { path: 'block-1.alignment.json', sha256: sha256(sidecar) },
        { path: 'block-1.request-id', sha256: sha256(requestId) },
      ]),
    );
    const packed = await packFilmSources(root, FILM);
    const expected = [
      'block-1.alignment.json',
      'block-1.request-id',
      'vo-v3/raw/block-1.mp3',
      'vo/block-2.mp3',
    ];
    assert.deepEqual(
      packed.manifest.files.map((file) => file.path),
      expected,
    );
    assert.deepEqual(tarEntries(packed.archive), expected);

    // The archive and manifest above are built before stale files appear locally.
    const staleRoot = Buffer.from('stale root');
    const staleNested = Buffer.from('stale nested');
    const recId = Buffer.from('rec id');
    const hiddenId = Buffer.from('hidden id');
    const notes = Buffer.from('notes');
    const neighborId = Buffer.from('neighbor id');
    const neighborSidecar = Buffer.from('neighbor sidecar');
    await writeFile(resolve(assetsOf(root), 'block-9.request-id'), staleRoot);
    await writeFile(resolve(assetsOf(root), 'vo-v3/raw/block-4.request-id'), staleNested);
    await mkdir(resolve(assetsOf(root), 'vo-v3/raw/.hidden'), { recursive: true });
    await writeFile(resolve(assetsOf(root), 'vo-v3/raw/.hidden/block-5.request-id'), hiddenId);
    await mkdir(resolve(assetsOf(root), 'rec'), { recursive: true });
    await writeFile(resolve(assetsOf(root), 'rec/block-8.request-id'), recId);
    await writeFile(resolve(assetsOf(root), 'notes.txt'), notes);
    const neighbor = resolve(root, 'video/block-i2/film/assets');
    await mkdir(neighbor, { recursive: true });
    await writeFile(resolve(neighbor, 'block-7.request-id'), neighborId);
    await writeFile(resolve(neighbor, 'block-7.alignment.json'), neighborSidecar);

    // Force one manifest audio file to be downloaded from the archive.
    await rm(resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3'));
    const result = await fetchSources(root, downloadLocal(packed.archive), FILM);
    assert.equal(result, 'fetched');

    assert.deepEqual(
      await readFile(resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3')),
      Buffer.from('first take'),
    );
    assert.deepEqual(await readFile(backupOf(root, 'block-9.request-id', staleRoot)), staleRoot);
    assert.deepEqual(
      await readFile(backupOf(root, 'vo-v3/raw/block-4.request-id', staleNested)),
      staleNested,
    );
    await assert.rejects(readFile(resolve(assetsOf(root), 'block-9.request-id')), /ENOENT/u);
    await assert.rejects(
      readFile(resolve(assetsOf(root), 'vo-v3/raw/block-4.request-id')),
      /ENOENT/u,
    );
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'rec/block-8.request-id')), recId);
    assert.deepEqual(
      await readFile(resolve(assetsOf(root), 'vo-v3/raw/.hidden/block-5.request-id')),
      hiddenId,
    );
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'notes.txt')), notes);
    assert.deepEqual(await readFile(resolve(neighbor, 'block-7.request-id')), neighborId);
    assert.deepEqual(await readFile(resolve(neighbor, 'block-7.alignment.json')), neighborSidecar);
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'block-1.alignment.json')), sidecar);
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'block-1.request-id')), requestId);

    const repacked = await packFilmSources(root, FILM);
    assert.deepEqual(
      repacked.manifest.files.map((file) => file.path),
      expected,
    );
    assert.deepEqual(tarEntries(repacked.archive), expected);
    const archivedRequestId = spawnSync('tar', ['-xOf', repacked.archive, 'block-1.request-id']);
    assert.equal(archivedRequestId.status, 0, archivedRequestId.stderr.toString());
    assert.deepEqual(archivedRequestId.stdout, requestId);
    assert.deepEqual(await readFile(resolve(assetsOf(root), 'block-1.alignment.json')), sidecar);
  } finally {
    await cleanup(root);
  }
});

await test('fetchSources retires stale request ids on the present fast path', async () => {
  const root = await makeFilm();
  try {
    await packFilmSources(root, FILM);
    const stale = Buffer.from('stale fast-path');
    await writeFile(resolve(assetsOf(root), 'block-3.request-id'), stale);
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
    assert.deepEqual(await readFile(backupOf(root, 'block-3.request-id', stale)), stale);
    await assert.rejects(readFile(resolve(assetsOf(root), 'block-3.request-id')), /ENOENT/u);
  } finally {
    await cleanup(root);
  }
});

await test('a corrupt archive returns skipped and leaves stale request ids unchanged', async () => {
  const root = await makeFilm();
  try {
    await packFilmSources(root, FILM);
    const stale = Buffer.from('stale nested');
    const stalePath = resolve(assetsOf(root), 'vo-v3/raw/block-4.request-id');
    await writeFile(stalePath, stale);
    await rm(resolve(assetsOf(root), 'vo-v3/raw/block-1.mp3'));
    const corrupt = resolve(root, 'corrupt.tar');
    await writeFile(corrupt, 'not an archive');
    let downloads = 0;
    const result = await fetchSources(
      root,
      async (_url, part) => {
        downloads += 1;
        await copyFile(corrupt, part);
      },
      FILM,
    );
    assert.equal(result, 'skipped');
    assert.equal(downloads, 1);
    assert.deepEqual(await readFile(stalePath), stale);
    await assert.rejects(
      readFile(backupOf(root, 'vo-v3/raw/block-4.request-id', stale)),
      /ENOENT/u,
    );
  } finally {
    await cleanup(root);
  }
});

await test('an identical .local backup safely retires the active stale request id', async () => {
  const root = await makeFilm();
  try {
    await packFilmSources(root, FILM);
    const stale = Buffer.from('same stale request');
    const stalePath = resolve(assetsOf(root), 'block-3.request-id');
    const backupPath = backupOf(root, 'block-3.request-id', stale);
    await writeFile(stalePath, stale);
    await writeFile(backupPath, stale);

    assert.equal(
      await fetchSources(root, () => Promise.reject(new Error('unexpected download')), FILM),
      'present',
    );
    await assert.rejects(readFile(stalePath), { code: 'ENOENT' });
    assert.deepEqual(await readFile(backupPath), stale);
  } finally {
    await cleanup(root);
  }
});

await test('an existing different .local backup skips and preserves both files', async () => {
  const root = await makeFilm();
  try {
    await packFilmSources(root, FILM);
    const stale = Buffer.from('stale backup');
    const existing = Buffer.from('existing backup');
    const stalePath = resolve(assetsOf(root), 'block-3.request-id');
    const backup = backupOf(root, 'block-3.request-id', stale);
    await writeFile(stalePath, stale);
    await writeFile(backup, existing);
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
    assert.deepEqual(await readFile(backup), existing);
  } finally {
    await cleanup(root);
  }
});

await test('sources check reports a missing file and passes when all are present', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'pack-film-sources-'));
  try {
    const assets = assetsOf(root);
    await mkdir(resolve(assets, 'vo'), { recursive: true });
    const present = Buffer.from('present');
    const later = Buffer.from('present later');
    await writeFile(resolve(assets, 'vo/block-1.mp3'), present);
    await writeManifest(
      root,
      manifestFor([
        { path: 'vo/block-1.mp3', sha256: sha256(present) },
        { path: 'vo/block-2.mp3', sha256: sha256(later) },
      ]),
    );
    assert.deepEqual(missingSources(FILM, root), ['vo/block-2.mp3']);
    assert.throws(
      () => assertSourcesRestored(FILM, root),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /block-i1/u);
        assert.match(error.message, /npm run video:fetch-sources/u);
        return true;
      },
    );
    await writeFile(resolve(assets, 'vo/block-2.mp3'), later);
    assert.deepEqual(missingSources(FILM, root), []);
    assert.doesNotThrow(() => assertSourcesRestored(FILM, root));
  } finally {
    await cleanup(root);
  }
});

await test('pack keeps listed files outside vo*/ and adds new takes', async () => {
  const root = await makeFilm();
  try {
    await mkdir(resolve(assetsOf(root), 'rec'), { recursive: true });
    await writeFile(resolve(assetsOf(root), 'rec/screen.png'), 'frame');
    await writeManifest(
      root,
      manifestFor([{ path: 'rec/screen.png', sha256: sha256(Buffer.from('frame')) }]),
    );
    const packed = await packFilmSources(root, FILM);
    assert.deepEqual(
      packed.manifest.files.map((file) => file.path),
      ['rec/screen.png', 'vo-v3/raw/block-1.mp3', 'vo/block-2.mp3'],
    );
  } finally {
    await cleanup(root);
  }
});

await test('pack keeps sources unpublished when the manifest has no address', async () => {
  const root = await makeFilm();
  try {
    const kept = manifestFor([{ path: 'vo/block-2.mp3', sha256: sha256(Buffer.from('x')) }]);
    await writeManifest(root, kept);
    const published = await readFile(manifestOf(root), 'utf8');
    await writeFile(manifestOf(root), published.replace(/^ {2}"url": .*\n/mu, ''));
    const packed = await packFilmSources(root, FILM);
    assert.equal(packed.manifest.url, undefined);
    assert.doesNotMatch(await readFile(manifestOf(root), 'utf8'), /"url"/u);
  } finally {
    await cleanup(root);
  }
});
