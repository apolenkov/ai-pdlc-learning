import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, posix, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

import {
  BLOCK_0A,
  GUIDE_VIDEO_DIR,
  readSourcesManifest,
  readVideoManifest,
  sourcesAssetsDir,
  sourcesManifestPath,
} from './guide-video.ts';
import { COURSE_FILM_VOICES, readCourseFilms } from './course-film-catalog.ts';
import { publishedVideos } from './landing-video.ts';
import { courseNavigationRow } from './site-navigation-contract.ts';
import type { VideoAsset } from './video-manifest.ts';

/**
 * Fetches the lesson videos from the GitHub release named in each video-manifest.json into the
 * git-ignored guides/assets/video/ and checks size and sha256. It never runs from tests or hooks, and
 * unavailability of the legacy media is reported as skipped. Fetching the two course film editions
 * for the public site fails on unavailable or invalid files.
 */
const hashOf = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
};

/** Streams a release asset into `part` over plain HTTPS (public repository, no token); throws on failure. */
const download = async (urlText: string, part: string): Promise<void> => {
  const response = await fetch(new URL(urlText), { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  await pipeline(response.body, createWriteStream(part));
};

const errorText = (error: unknown): string =>
  String(error instanceof Error ? error.message : error).replace(/[\r\n]+/gu, ' ');

const existingHash = async (path: string): Promise<string | undefined> => {
  try {
    return await hashOf(path);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
      return undefined;
    throw error;
  }
};

const matches = async (path: string, sha256: string): Promise<boolean> =>
  (await existingHash(path)) === sha256;

const staleRequestIdPattern = /^block-.*\.request-id$/u;
const portablePath = (path: string): string => path.split(sep).join('/');
const normalizePortablePath = (path: string): string => {
  const normalized = posix.normalize(portablePath(path)).replace(/\/+$/u, '');
  return normalized === '.' ? '' : normalized;
};
const sha256Pattern = /^[0-9a-f]{64}$/iu;

/**
 * Canonical relative path of an archive entry. The manifest spelling and exactly one leading `./`
 * are accepted, with a single trailing `/` marking a directory. Traversal, absolute and drive
 * paths, empty or `.` segments, repeated `./` and root entries are rejected without normalization.
 */
const archiveEntryPath = (entry: string): string | undefined => {
  const withoutDirectorySlash = entry.endsWith('/') ? entry.slice(0, -1) : entry;
  const path = withoutDirectorySlash.startsWith('./')
    ? withoutDirectorySlash.slice(2)
    : withoutDirectorySlash;
  if (path === '' || path.startsWith('/') || path.startsWith('./') || /^[A-Za-z]:/u.test(path))
    return undefined;
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..'))
    return undefined;
  return segments.join('/');
};

const collectStaleRequestIds = async (directory: string, found: string[]): Promise<void> => {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collectStaleRequestIds(path, found);
    else if (entry.isFile() && staleRequestIdPattern.test(entry.name)) found.push(path);
  }
};

interface StaleRetirement {
  readonly path: string;
  readonly relativePath: string;
  readonly backup: string;
  readonly backupMatches: boolean;
}

/**
 * Plans the move of stale request-id files out of the active tree without touching the disk. Only
 * the assets root and top-level vo* directories are scanned; rec/, hidden directories and other
 * films' assets are left alone.
 */
const planStaleRequestIds = async (
  target: string,
  manifestPaths: ReadonlySet<string>,
): Promise<StaleRetirement[]> => {
  const entries = await readdir(target, { withFileTypes: true }).catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  });
  const stale: string[] = [];
  for (const entry of entries) {
    const path = resolve(target, entry.name);
    if (entry.isFile() && staleRequestIdPattern.test(entry.name)) stale.push(path);
    else if (entry.isDirectory() && entry.name.startsWith('vo'))
      await collectStaleRequestIds(path, stale);
  }
  const manifested = new Set(Array.from(manifestPaths, normalizePortablePath));
  const pending: StaleRetirement[] = [];
  for (const path of stale) {
    const relativePath = normalizePortablePath(relative(target, path));
    if (manifested.has(relativePath)) continue;
    const hash = await existingHash(path);
    if (hash === undefined) continue;
    const backup = `${relativePath}.local-${hash.slice(0, 12)}`;
    const backupHash = await existingHash(resolve(target, backup)).catch((error: unknown) => {
      throw new Error(
        `cannot retire ${relativePath}: ${backup} is not usable (${errorText(error)})`,
        { cause: error },
      );
    });
    if (backupHash !== undefined && backupHash !== hash)
      throw new Error(`cannot retire ${relativePath}: ${backup} already exists`);
    pending.push({ path, relativePath, backup, backupMatches: backupHash === hash });
  }
  return pending;
};

type RenameFile = (from: string, to: string) => Promise<void>;

const applyStaleRetirement = async (
  target: string,
  pending: readonly StaleRetirement[],
  renameFile: RenameFile = rename,
): Promise<void> => {
  const completed: StaleRetirement[] = [];
  try {
    for (const item of pending) {
      if (item.backupMatches) await rm(item.path);
      else await renameFile(item.path, resolve(target, item.backup));
      completed.push(item);
      process.stderr.write(
        `fetch-guide-video: retired stale ${item.relativePath} as ${item.backup}\n`,
      );
    }
  } catch (error) {
    const rollbackFailures: string[] = [];
    for (const item of completed.reverse()) {
      try {
        if (item.backupMatches) await copyFile(resolve(target, item.backup), item.path);
        else await renameFile(resolve(target, item.backup), item.path);
      } catch (rollbackError) {
        rollbackFailures.push(`${item.relativePath}: ${errorText(rollbackError)}`);
      }
    }
    if (rollbackFailures.length > 0)
      throw new Error(`${errorText(error)}; rollback failed for ${rollbackFailures.join('; ')}`, {
        cause: error,
      });
    throw error;
  }
};

/** Moves stale request-id files out of the active tree, rolling back a partial move. */
export const retireStaleRequestIds = async (
  target: string,
  manifestPaths: ReadonlySet<string>,
  renameFile: RenameFile = rename,
): Promise<void> => {
  const pending = await planStaleRequestIds(target, manifestPaths);
  await applyStaleRetirement(target, pending, renameFile);
};

type SourcesManifest = Awaited<ReturnType<typeof readSourcesManifest>>;
type SourcesManifestFile = SourcesManifest['files'][number];
interface MissingSource {
  readonly file: SourcesManifestFile;
  readonly localHash: string | undefined;
}
interface LocalBackup {
  readonly kept: string;
  readonly keptMatches: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isUnknownArray = (value: unknown): value is readonly unknown[] => Array.isArray(value);

const validateSourcesManifestFile = (value: unknown, seen: Set<string>): void => {
  if (!isRecord(value)) throw new Error('sources manifest has a file without a path');
  const path = value.path;
  if (typeof path !== 'string' || path.trim() === '')
    throw new Error('sources manifest has a file without a path');
  const normalized = normalizePortablePath(path);
  if (
    normalized === '' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.startsWith('/') ||
    /^[a-z]:/iu.test(normalized)
  )
    throw new Error(`sources manifest has an unsafe file path: ${path}`);
  if (seen.has(normalized)) throw new Error(`sources manifest repeats ${normalized}`);
  seen.add(normalized);
  const sha256 = value.sha256;
  if (typeof sha256 !== 'string' || !sha256Pattern.test(sha256))
    throw new Error(`sources manifest has an invalid sha256 for ${normalized}`);
};

const validateSourcesManifest = (manifest: SourcesManifest): void => {
  const files: unknown = manifest.files;
  if (!isUnknownArray(files) || files.length === 0)
    throw new Error('sources manifest has no files');
  const seen = new Set<string>();
  for (const file of files) validateSourcesManifestFile(file, seen);
};

async function fetchVideoAsset(
  root: string,
  asset: VideoAsset,
  downloadFile: typeof download,
): Promise<boolean> {
  const target = resolve(root, GUIDE_VIDEO_DIR, asset.file);
  if ((await matches(target, asset.sha256)) && (await stat(target)).size === asset.size)
    return false;
  const work = await mkdtemp(resolve(dirname(target), '.video-'));
  try {
    const part = resolve(work, 'download.part');
    await downloadFile(asset.url, part);
    const size = (await stat(part)).size;
    if (size !== asset.size || (await hashOf(part)) !== asset.sha256)
      throw new Error(`${asset.file}: downloaded file does not match the manifest (${size} bytes)`);
    await rename(part, target);
    return true;
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

export const fetchGuideVideo = async (
  root = process.cwd(),
  downloadFile = download,
  spec: { readonly manifest: string } = BLOCK_0A,
): Promise<'present' | 'fetched' | 'skipped'> => {
  try {
    const manifest = await readVideoManifest(root, spec);
    const english = manifest.localized?.en?.video;
    const assets = english ? [manifest, english] : [manifest];
    let fetched = false;
    for (const asset of assets)
      if (await fetchVideoAsset(root, asset, downloadFile)) fetched = true;
    return fetched ? 'fetched' : 'present';
  } catch (error) {
    process.stderr.write(
      `fetch-guide-video: skipped, lesson video not available (${errorText(error)})\n`,
    );
    return 'skipped';
  }
};

const tarEntries = (tar: string): Promise<string[]> =>
  new Promise((done, fail) => {
    const list = spawn('tar', ['-tf', tar], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    list.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
    });
    list.on('error', fail);
    list.on('close', (code) =>
      code === 0 ? done(out.split('\n').filter(Boolean)) : fail(new Error('tar -t failed')),
    );
  });

const untar = (tar: string, dir: string): Promise<void> =>
  new Promise((done, fail) => {
    const extract = spawn('tar', ['-xf', tar, '-C', dir], { stdio: 'ignore' });
    extract.on('error', fail);
    extract.on('close', (code) => (code === 0 ? done() : fail(new Error('tar -x failed'))));
  });

const missingSources = async (
  target: string,
  files: readonly SourcesManifestFile[],
): Promise<MissingSource[]> => {
  const missing: MissingSource[] = [];
  for (const file of files) {
    const localHash = await existingHash(resolve(target, file.path));
    if (localHash !== file.sha256) missing.push({ file, localHash });
  }
  return missing;
};

const planLocalBackups = async (
  target: string,
  missing: readonly MissingSource[],
): Promise<Map<string, LocalBackup>> => {
  const localBackups = new Map<string, LocalBackup>();
  for (const { file, localHash } of missing) {
    if (localHash === undefined) continue;
    const kept = `${file.path}.local-${localHash.slice(0, 12)}`;
    const keptHash = await existingHash(resolve(target, kept)).catch((error: unknown) => {
      throw new Error(
        `cannot keep local ${file.path}: ${kept} is not usable (${errorText(error)})`,
        { cause: error },
      );
    });
    if (keptHash !== undefined && keptHash !== localHash)
      throw new Error(`cannot keep local ${file.path}: ${kept} already exists`);
    localBackups.set(file.path, { kept, keptMatches: keptHash === localHash });
  }
  return localBackups;
};

const allowedArchiveEntries = (files: readonly SourcesManifestFile[]): Set<string> =>
  new Set(
    files.flatMap((file) => {
      const path = archiveEntryPath(file.path);
      if (path === undefined) throw new Error(`invalid source path in the manifest: ${file.path}`);
      return path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'));
    }),
  );

const assertArchiveEntries = async (tar: string, allowed: ReadonlySet<string>): Promise<void> => {
  if (
    (await tarEntries(tar)).some((entry) => {
      const path = archiveEntryPath(entry);
      return path === undefined || !allowed.has(path);
    })
  )
    throw new Error('archive has entries that are not in the manifest');
};

const verifyUnpackedSources = async (
  unpacked: string,
  files: readonly SourcesManifestFile[],
): Promise<void> => {
  for (const file of files)
    if (!(await matches(resolve(unpacked, file.path), file.sha256)))
      throw new Error(`${file.path} does not match the manifest`);
};

const installMissingSources = async (
  unpacked: string,
  target: string,
  missing: readonly MissingSource[],
  localBackups: ReadonlyMap<string, LocalBackup>,
): Promise<void> => {
  const local = (path: string): string => resolve(target, path);
  for (const { file, localHash } of missing) {
    const targetFile = local(file.path);
    if (localHash !== undefined) {
      const backup = localBackups.get(file.path);
      if (backup === undefined) throw new Error(`no local backup planned for ${file.path}`);
      if (backup.keptMatches) await rm(local(backup.kept));
      await rename(targetFile, local(backup.kept));
      process.stderr.write(`fetch-guide-video: kept local ${file.path} as ${backup.kept}\n`);
    }
    await mkdir(dirname(targetFile), { recursive: true });
    await rename(resolve(unpacked, file.path), targetFile);
  }
};

/**
 * Fetches the raw sources of a film (sources-manifest.json: recordings, voice-over) into the git-ignored
 * video/<block>/film/assets/. Files that already match the manifest are not touched.
 */
export const fetchSources = async (
  root = process.cwd(),
  downloadFile = download,
  block = 'block-0a',
): Promise<'present' | 'fetched' | 'skipped'> => {
  let work: string | undefined;
  try {
    const manifest = await readSourcesManifest(root, block);
    validateSourcesManifest(manifest);
    const target = resolve(root, sourcesAssetsDir(block));
    const manifestPaths = new Set(manifest.files.map((file) => normalizePortablePath(file.path)));
    const missing = await missingSources(target, manifest.files);
    const retirement = await planStaleRequestIds(target, manifestPaths);
    const localBackups = await planLocalBackups(target, missing);
    if (missing.length === 0) {
      await applyStaleRetirement(target, retirement);
      return 'present';
    }
    if (manifest.url === undefined) throw new Error('not published, the author keeps them');
    await mkdir(target, { recursive: true });
    work = await mkdtemp(resolve(target, '.sources-'));
    const tar = resolve(work, `${manifest.file}.part`);
    await downloadFile(manifest.url, tar);
    const size = (await stat(tar)).size;
    if (size !== manifest.size || (await hashOf(tar)) !== manifest.sha256)
      throw new Error(`downloaded archive does not match the manifest (${size} bytes)`);
    const allowed = allowedArchiveEntries(manifest.files);
    await assertArchiveEntries(tar, allowed);
    const unpacked = resolve(work, 'x');
    await mkdir(unpacked);
    await untar(tar, unpacked);
    await verifyUnpackedSources(unpacked, manifest.files);
    await installMissingSources(unpacked, target, missing, localBackups);
    await applyStaleRetirement(target, retirement);
    return 'fetched';
  } catch (error) {
    process.stderr.write(
      `fetch-guide-video: skipped, ${block} sources not available (${errorText(error)})\n`,
    );
    return 'skipped';
  } finally {
    try {
      if (work) await rm(work, { recursive: true, force: true });
    } catch {
      /* Cleanup must not replace the fetch result or its diagnostic. */
    }
  }
};

/** Every block that has a tracked sources-manifest.json, or block-0a alone so that a missing manifest is still reported. */
const sourceBlocks = async (root: string): Promise<string[]> => {
  const dirs = await readdir(resolve(root, 'video'), { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const dir of dirs)
    if (
      dir.isDirectory() &&
      (await stat(resolve(root, sourcesManifestPath(dir.name))).then(
        () => true,
        () => false,
      ))
    )
      found.push(dir.name);
  return found.length > 0 ? found.sort() : ['block-0a'];
};

async function fetchPublishedVideos(root: string): Promise<void> {
  const publicSite = courseNavigationRow() === 'public';
  for (const spec of publishedVideos()) {
    const result = await fetchGuideVideo(root, download, spec);
    if (result === 'skipped') {
      if (publicSite) process.exitCode = 1;
      return;
    }
    process.stdout.write(`fetch-guide-video: ${result} (${spec.page})\n`);
  }
  if (!publicSite) return;
  try {
    for (const film of await readCourseFilms(root)) {
      for (const voice of COURSE_FILM_VOICES) {
        const { video } = film.editions[voice];
        const fetched = await fetchVideoAsset(root, video, download);
        process.stdout.write(
          `fetch-guide-video: ${fetched ? 'fetched' : 'present'} (${video.file})\n`,
        );
      }
    }
  } catch (error) {
    process.stderr.write(`fetch-guide-video: course film download failed (${errorText(error)})\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const root = process.cwd();
  if (process.argv.includes('--sources')) {
    for (const block of await sourceBlocks(root)) {
      const result = await fetchSources(root, download, block);
      if (result !== 'skipped') process.stdout.write(`fetch-guide-video: ${result} (${block})\n`);
    }
  } else {
    await fetchPublishedVideos(root);
  }
}
