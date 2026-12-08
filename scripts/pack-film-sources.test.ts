import assert from 'node:assert/strict';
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
