import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { mediaUrl } from './media-release.ts';
import { readSourcesManifest, sourcesAssetsDir, sourcesManifestPath } from './video-manifest.ts';
import type { SourcesManifest } from './video-manifest.ts';

const ROOT = resolve(import.meta.dirname, '..');
const LOCAL_COPY = /\.local-[0-9a-f]{12}$/iu;

type ManifestFile = SourcesManifest['files'][number];

const hashOf = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
};

const exists = async (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );

const isVoiceFile = (path: string): boolean => {
  const name = basename(path);
  return !name.startsWith('.') && !name.endsWith('.alignment.json') && !LOCAL_COPY.test(name);
};

const walk = async (assets: string, dir: string, found: string[]): Promise<void> => {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) await walk(assets, path, found);
    else if (entry.isFile()) {
      const pathFromAssets = relative(assets, path).split(sep).join('/');
      if (isVoiceFile(pathFromAssets)) found.push(pathFromAssets);
    }
  }
};

const voiceFiles = async (assets: string): Promise<string[]> => {
  const entries = await readdir(assets, { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries)
    if (entry.isDirectory() && entry.name.startsWith('vo'))
      await walk(assets, resolve(assets, entry.name), found);
  return found.sort();
};

const existingManifest = async (
  root: string,
  film: string,
): Promise<SourcesManifest | undefined> => {
  const path = resolve(root, sourcesManifestPath(film));
  return (await exists(path)) ? readSourcesManifest(root, film) : undefined;
};

const missingListed = async (
  assets: string,
  manifest: SourcesManifest | undefined,
): Promise<string[]> => {
  const missing: string[] = [];
  for (const file of manifest?.files ?? [])
    if (!(await exists(resolve(assets, file.path)))) missing.push(file.path);
  return missing;
};

/** The shape of the tracked manifests: head keys, then one file per line (keeps them small). */
export const formatSourcesManifest = (manifest: SourcesManifest): string => {
  const { file, sha256, size, url, version, excluded, files } = manifest;
  const head = JSON.stringify({ file, sha256, size, url, version, excluded }, null, 2).slice(0, -2);
  const rows = files.map(
    (row) => `    { "path": ${JSON.stringify(row.path)}, "sha256": ${JSON.stringify(row.sha256)} }`,
  );
  return `${head},\n  "files": [\n${rows.join(',\n')}\n  ]\n}\n`;
};

const runTar = (assets: string, list: string, archive: string): void => {
  // The archive is public: no user names and no macOS attributes inside (flags of bsdtar and GNU tar).
  const clean = ['--numeric-owner', '--no-xattrs'];
  const result = spawnSync('tar', [...clean, '-cf', archive, '-T', list], {
    cwd: assets,
    encoding: 'utf8',
    env: { ...process.env, COPYFILE_DISABLE: '1' },
  });
  if (result.status !== 0)
    throw new Error(`tar: ${result.stderr?.trim() || `exit ${result.status ?? 'signal'}`}`);
};

export type PackedFilmSources = Readonly<{
  archive: string;
  manifest: SourcesManifest;
}>;

/** Пакует локальную озвучку ролика в dist/sources и переписывает его sources-manifest.json. */
export const packFilmSources = async (root: string, film: string): Promise<PackedFilmSources> => {
  const assets = resolve(root, sourcesAssetsDir(film));
  const previous = await existingManifest(root, film);
  const missing = await missingListed(assets, previous);
  if (missing.length)
    throw new Error(
      `${film}: в манифесте есть отсутствующие файлы: ${missing.slice(0, 3).join(', ')}`,
    );
  // Everything already listed stays (block-0 also keeps screen recordings), new voice files join.
  const listed = (previous?.files ?? []).map((file) => file.path);
  const paths = [...new Set([...listed, ...(await voiceFiles(assets))])].sort();
  if (!paths.length) throw new Error(`${film}: нет файлов озвучки для упаковки`);
  const files: ManifestFile[] = [];
  for (const path of paths) files.push({ path, sha256: await hashOf(resolve(assets, path)) });

  const output = resolve(root, 'dist/sources');
  await mkdir(output, { recursive: true });
  const work = await mkdtemp(resolve(output, '.pack-'));
  try {
    const list = resolve(work, 'files.txt');
    const temporary = resolve(work, 'sources.tar');
    await writeFile(list, `${paths.join('\n')}\n`);
    runTar(assets, list, temporary);
    const digest = await hashOf(temporary);
    const version = digest.slice(0, 12);
    const file = `${film}-sources.tar`;
    const manifest: SourcesManifest = {
      file,
      sha256: digest,
      size: (await stat(temporary)).size,
      // A manifest without an address (block-0) means the author keeps the sources: stay unpublished.
      ...(previous && previous.url === undefined ? {} : { url: mediaUrl(file, digest) }),
      version,
      files,
      excluded: previous?.excluded ?? [],
    };
    const archive = resolve(output, `${version}-${file}`);
    await rename(temporary, archive);
    await writeFile(resolve(root, sourcesManifestPath(film)), formatSourcesManifest(manifest));
    return { archive, manifest };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
};

const usage = (): void =>
  console.log('Использование: node --experimental-strip-types scripts/pack-film-sources.ts <film>');

const main = async (): Promise<void> => {
  const [film] = process.argv.slice(2);
  if (!film || film === '--help' || film === '-h') {
    usage();
    if (!film) process.exitCode = 1;
    return;
  }
  const { archive, manifest } = await packFilmSources(ROOT, film);
  const path = relative(ROOT, archive).split(sep).join('/');
  console.log(path);
  console.log(
    manifest.url === undefined
      ? 'not published: the author keeps these sources, do not upload them'
      : `gh release upload media-v1 ${path} -R apolenkov/ai-pdlc-learning-site`,
  );
};

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    await main();
  } catch (error: unknown) {
    process.stderr.write(
      `pack-film-sources: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}
