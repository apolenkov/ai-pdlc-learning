import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

import {
  GUIDE_VIDEO_DIR,
  GUIDE_VIDEOS,
  localizedTrackPaths,
  mapKey,
  readVideoManifest,
} from './guide-video.ts';
import type { VideoSpec } from './guide-video-spec.ts';
import { LANDING_VIDEO } from './landing-video.ts';
import { findTranslation } from './i18n/core.ts';
import { hebrewDictionary } from './i18n/hebrew/catalogs.ts';
import {
  addCourseFilmFixture,
  checkRussianDefaultMismatch,
  localizedLandingFixture,
} from './course-film-pages-test-support.ts';
import { filmChaptersId } from './course-film-catalog.ts';

const workflowRuns = async (): Promise<string[]> => {
  const flow: unknown = parse(await readFile('.github/workflows/pages.yml', 'utf8'));
  assert.ok(flow && typeof flow === 'object' && 'jobs' in flow);
  const jobs = flow.jobs;
  assert.ok(jobs && typeof jobs === 'object' && 'build' in jobs);
  const build = jobs.build;
  assert.ok(build && typeof build === 'object' && 'steps' in build && Array.isArray(build.steps));
  const steps: unknown[] = build.steps;
  return steps.flatMap((step) =>
    step && typeof step === 'object' && 'run' in step && typeof step.run === 'string'
      ? [step.run]
      : [],
  );
};

const digest = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const recordField = (value: unknown, key: string): Record<string, unknown> | undefined => {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return isRecord(field) ? field : undefined;
};

const stringValue = (value: unknown): string => {
  assert.ok(typeof value === 'string');
  return value;
};

const writeJson = async (path: string, value: unknown): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
};

const fixtureVideo = (
  manifest: Record<string, unknown>,
  file: string,
  bytes: Buffer,
): Record<string, unknown> => {
  const video = {
    file,
    size: bytes.length,
    sha256: digest(bytes),
    url: `https://example.test/${file}`,
  };
  const english = recordField(recordField(manifest, 'localized'), 'en');
  const englishVideo = recordField(english, 'video');
  if (english && englishVideo) english.video = { ...englishVideo, ...video };
  return { ...manifest, ...video };
};

const fixtureEnglishVariant = async (
  manifest: Record<string, unknown>,
  index: number,
  spec: (typeof GUIDE_VIDEOS)[number],
  root: string,
  englishBytes: Buffer,
): Promise<Record<string, unknown> | undefined> => {
  const localized = recordField(manifest, 'localized') ?? {};
  const englishManifest = recordField(localized, 'en') ?? {};
  const sourceVideo = recordField(englishManifest, 'video');
  const englishVideo =
    sourceVideo || index === 0
      ? {
          ...(sourceVideo ?? {}),
          file: `guide-${index}-en.mp4`,
          size: englishBytes.length,
          sha256: digest(englishBytes),
          url: `https://example.test/guide-${index}-en.mp4`,
        }
      : undefined;
  if (englishVideo) englishManifest.video = englishVideo;
  if (index === 0) {
    const captionFile = 'guide-0-dub.en.vtt';
    const captionBytes = Buffer.from('WEBVTT\n\n00:00:00.200 --> 00:00:02.100\nEN dub cue.\n');
    const captionPath = resolve(root, dirname(spec.manifest), captionFile);
    await mkdir(dirname(captionPath), { recursive: true });
    await writeFile(captionPath, captionBytes);
    englishManifest.captions = {
      file: captionFile,
      size: captionBytes.length,
      sha256: digest(captionBytes),
    };
  }
  localized.en = englishManifest;
  manifest.localized = localized;
  return englishVideo;
};

const scriptConfig = (
  spec: (typeof GUIDE_VIDEOS)[number],
  locale: 'en' | 'ru' | 'he',
  file: string,
  vtt: string,
  sourceRoot: string,
): string => {
  const goal = spec.extra
    ? ` data-goal="${
        locale === 'en'
          ? (spec.extra.goalEn ?? spec.extra.goal)
          : locale === 'he'
            ? (findTranslation(spec.extra.goal, hebrewDictionary(spec.page, sourceRoot)) ??
              spec.extra.goal)
            : spec.extra.goal
      }"`
    : '';
  return `<script type="application/json" id="${filmChaptersId(spec)}" data-file="${file}" data-vtt="${vtt}" data-asset-base="../../media/guides/assets/video/"${goal}>[]</script>`;
};

const hebrewTrackPaths = (spec: (typeof GUIDE_VIDEOS)[number]) => ({
  vtt: spec.vtt.replace(/\.vtt$/u, '.he.vtt'),
  chapters: spec.chapters.replace(/\.chapters\.json$/u, '.chapters.he.json'),
});

const addHebrewGuideFixture = async (
  sourceRoot: string,
  root: string,
  guideMedia: string,
  spec: VideoSpec,
  baseFile: string,
  pageConfigs: Map<string, string[]>,
  mapRows: Map<'en' | 'ru' | 'he', Map<string, string[]>>,
): Promise<void> => {
  const tracks = hebrewTrackPaths(spec);
  for (const sourceTrack of [tracks.vtt, tracks.chapters]) {
    const bytes = await readFile(resolve(sourceRoot, sourceTrack));
    const fixturePath = resolve(root, sourceTrack);
    await mkdir(dirname(fixturePath), { recursive: true });
    await writeFile(fixturePath, bytes);
    await writeFile(resolve(guideMedia, basename(sourceTrack)), bytes);
  }
  const pageKey = `he/${spec.page}`;
  const configs = pageConfigs.get(pageKey) ?? [];
  configs.push(scriptConfig(spec, 'he', baseFile, basename(tracks.vtt), sourceRoot));
  pageConfigs.set(pageKey, configs);
  const mapPage =
    spec.page.startsWith('guides/i') || spec.page === 'guides/intent.html'
      ? 'guides/intent.html'
      : 'guides/index.html';
  const rows = mapRows.get('he')!.get(mapPage) ?? [];
  rows.push(
    `<li data-film="${mapKey(spec)}" data-src="../../media/guides/assets/video/${baseFile}"></li>`,
  );
  mapRows.get('he')!.set(mapPage, rows);
};

const createGuideFixture = async (
  sourceRoot: string,
  root: string,
): Promise<Map<string, Buffer>> => {
  const siteRoot = resolve(root, 'dist/site');
  const guideMedia = resolve(siteRoot, 'media/guides/assets/video');
  await mkdir(guideMedia, { recursive: true });
  const guideBytes = new Map<string, Buffer>();
  const pageConfigs = new Map<string, string[]>();
  const mapRows = new Map<'en' | 'ru' | 'he', Map<string, string[]>>([
    ['en', new Map()],
    ['ru', new Map()],
    ['he', new Map()],
  ]);
  for (const [index, spec] of GUIDE_VIDEOS.entries()) {
    const manifestPath = resolve(sourceRoot, spec.manifest);
    const sourceManifest: unknown = JSON.parse(await readFile(manifestPath, 'utf8'));
    assert.ok(isRecord(sourceManifest));
    const baseFile = `guide-${index}.mp4`;
    const baseBytes = Buffer.from(`synthetic guide media ${index}`);
    const manifest = fixtureVideo(sourceManifest, baseFile, baseBytes);
    const englishBytes = Buffer.from(`synthetic English guide media ${index}`);
    const englishVideo = await fixtureEnglishVariant(manifest, index, spec, root, englishBytes);
    const mediaFiles = [
      { asset: manifest, bytes: baseBytes },
      ...(englishVideo ? [{ asset: englishVideo, bytes: englishBytes }] : []),
    ];
    await writeJson(resolve(root, spec.manifest), manifest);
    const fixtureManifest = await readVideoManifest(root, spec);
    for (const { asset, bytes } of mediaFiles) {
      const name = stringValue(asset.file);
      await cacheVideo(root, name, bytes);
      guideBytes.set(name, bytes);
    }

    for (const locale of ['en', 'ru'] as const) {
      const tracks = localizedTrackPaths(spec, locale, fixtureManifest);
      for (const sourceTrack of [tracks.vtt, tracks.chapters]) {
        const sourcePath =
          index === 0 && locale === 'en' && sourceTrack.endsWith('guide-0-dub.en.vtt')
            ? resolve(root, sourceTrack)
            : resolve(sourceRoot, sourceTrack);
        const fixturePath = resolve(root, sourceTrack);
        await mkdir(dirname(fixturePath), { recursive: true });
        const bytes = await readFile(sourcePath);
        await writeFile(fixturePath, bytes);
        await writeFile(resolve(guideMedia, basename(sourceTrack)), bytes);
      }
      const localeManifest = locale === 'en' && englishVideo ? englishVideo : manifest;
      const pageKey = `${locale}/${spec.page}`;
      const configs = pageConfigs.get(pageKey) ?? [];
      configs.push(
        scriptConfig(
          spec,
          locale,
          stringValue(localeManifest.file),
          basename(tracks.vtt),
          sourceRoot,
        ),
      );
      pageConfigs.set(pageKey, configs);

      const mapPage =
        spec.page.startsWith('guides/i') || spec.page === 'guides/intent.html'
          ? 'guides/intent.html'
          : 'guides/index.html';
      const rows = mapRows.get(locale)!.get(mapPage) ?? [];
      rows.push(
        `<li data-film="${mapKey(spec)}" data-src="../../media/guides/assets/video/${stringValue(localeManifest.file)}"></li>`,
      );
      mapRows.get(locale)!.set(mapPage, rows);
    }
    await addHebrewGuideFixture(sourceRoot, root, guideMedia, spec, baseFile, pageConfigs, mapRows);
  }

  for (const [key, configs] of pageConfigs) {
    const page = resolve(siteRoot, key);
    await mkdir(dirname(page), { recursive: true });
    await writeFile(
      page,
      `<html><body><script src="../../media/guides/assets/video/guide-video.js"></script>${configs.join('')}</body></html>`,
    );
  }

  for (const locale of ['en', 'ru', 'he'] as const) {
    for (const [mapPage, rows] of mapRows.get(locale)!) {
      const path = resolve(siteRoot, locale, mapPage);
      await mkdir(dirname(path), { recursive: true });
      const pageKey = `${locale}/${mapPage}`;
      const configs = pageConfigs.get(pageKey) ?? [];
      await writeFile(
        path,
        `<html><body><ul>${rows.join('')}</ul>${configs.join('')}<script src="../../media/guides/assets/video/guide-video.js"></script></body></html>`,
      );
    }
  }

  return guideBytes;
};

/** The downloaded copy of a first render, where the build and the checker read it. */
const cacheVideo = async (root: string, name: string, bytes: Buffer): Promise<void> => {
  await mkdir(resolve(root, GUIDE_VIDEO_DIR), { recursive: true });
  await writeFile(resolve(root, GUIDE_VIDEO_DIR, name), bytes);
};

/** A first render copied into the site is refused. */
const checkPublishedFirstRender = async (
  output: string,
  bytes: Buffer,
  run: () => { status: number | null; stderr: string },
): Promise<void> => {
  await writeFile(output, bytes);
  const shipped = run();
  assert.notEqual(shipped.status, 0);
  assert.match(shipped.stderr, /a film replaced by a course film must not be published/u);
  await rm(output);
};

const createLandingFixture = async (sourceRoot: string, root: string): Promise<string[]> => {
  const siteRoot = resolve(root, 'dist/site');
  const landingMedia = resolve(siteRoot, 'media/landing-route');
  await mkdir(landingMedia, { recursive: true });
  const landingManifestPath = resolve(sourceRoot, LANDING_VIDEO.manifest);
  const landingSource: unknown = JSON.parse(await readFile(landingManifestPath, 'utf8'));
  assert.ok(isRecord(landingSource));
  const landingBytes = Buffer.from('synthetic landing video');
  const landingEnglishBytes = Buffer.from('synthetic English landing video');
  const landingManifest = fixtureVideo(landingSource, 'landing-ru.mp4', landingBytes);
  const landingLocalized = recordField(landingManifest, 'localized');
  const landingEnglish = recordField(landingLocalized, 'en');
  const landingEnglishVideo = recordField(landingEnglish, 'video');
  assert.ok(landingLocalized && landingEnglish && landingEnglishVideo);
  landingEnglish.video = {
    ...landingEnglishVideo,
    file: 'landing-en.mp4',
    size: landingEnglishBytes.length,
    sha256: digest(landingEnglishBytes),
    url: 'https://example.test/landing-en.mp4',
  };
  await writeJson(resolve(root, LANDING_VIDEO.manifest), landingManifest);
  await cacheVideo(root, 'landing-ru.mp4', landingBytes);
  await cacheVideo(root, 'landing-en.mp4', landingEnglishBytes);

  const sourceLandingDir = dirname(landingManifestPath);
  const russianTracks = recordField(landingManifest, 'tracks');
  assert.ok(russianTracks);
  const russianCaptions = recordField(russianTracks, 'captions');
  const englishCaptions = recordField(landingEnglish, 'captions');
  assert.ok(russianCaptions && englishCaptions);
  const landingTracks = [
    russianTracks.captions,
    russianTracks.chapters,
    landingEnglish.captions,
    landingEnglish.chapters,
  ];
  for (const track of landingTracks) {
    assert.ok(isRecord(track));
    const file = stringValue(track.file);
    const bytes = await readFile(resolve(sourceLandingDir, file));
    await writeFile(resolve(root, 'video/landing-route', file), bytes);
    await writeFile(resolve(landingMedia, file), bytes);
  }
  const hebrewTrackFiles = [
    stringValue(russianCaptions.file).replace(/\.vtt$/u, '.he.vtt'),
    stringValue(recordField(russianTracks, 'chapters')?.file).replace(/\.vtt$/u, '.he.vtt'),
  ];
  for (const file of hebrewTrackFiles) {
    const bytes = await readFile(resolve(sourceLandingDir, file));
    await writeFile(resolve(root, 'video/landing-route', file), bytes);
    await writeFile(resolve(landingMedia, file), bytes);
  }

  const englishChapters = stringValue(recordField(landingEnglish, 'chapters')?.file);
  const englishLanding = (base: string) =>
    localizedLandingFixture(
      base,
      'landing-en.mp4',
      stringValue(englishCaptions.file),
      englishChapters,
      'en',
    );
  await writeFile(resolve(siteRoot, 'en/index.html'), englishLanding('../media/landing-route/'));
  await writeFile(
    resolve(siteRoot, 'ru/index.html'),
    localizedLandingFixture(
      '../media/landing-route/',
      'landing-ru.mp4',
      stringValue(russianCaptions.file),
      stringValue(recordField(russianTracks, 'chapters')?.file),
      'ru',
    ),
  );
  await writeFile(
    resolve(siteRoot, 'he/index.html'),
    localizedLandingFixture(
      '../media/landing-route/',
      'landing-ru.mp4',
      hebrewTrackFiles[0]!,
      hebrewTrackFiles[1]!,
      'he',
    ),
  );
  await writeFile(resolve(siteRoot, 'index.html'), englishLanding('./media/landing-route/'));
  return hebrewTrackFiles;
};

await test('Pages verifies localized tracks against manifests in one shared media tree', async (t) => {
  const sourceRoot = process.cwd();
  const root = await mkdtemp(resolve(tmpdir(), 'pages-videos-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await symlink(resolve('scripts'), resolve(root, 'scripts'));
  const guideBytes = await createGuideFixture(sourceRoot, root);
  const hebrewTrackFiles = await createLandingFixture(sourceRoot, root);
  const siteRoot = resolve(root, 'dist/site');
  const guideMedia = resolve(siteRoot, 'media/guides/assets/video');
  const newVideo = await addCourseFilmFixture(sourceRoot, root, siteRoot);

  const lines = await workflowRuns();
  const command = lines.find((line) => line.includes('check-pages-videos.ts'));
  assert.ok(command, 'the Pages workflow must run check-pages-videos.ts');
  assert.match(command, /check-pages-videos\.ts dist\/site$/u);
  const at = (needle: string) => lines.findIndex((line) => line.includes(needle));
  assert.ok(at('video:fetch') >= 0 && at('video:fetch') < at('build:site'), 'videos come first');
  assert.ok(at('build:site') >= 0 && at('build:site') < lines.indexOf(command));

  const run = () =>
    spawnSync('sh', ['-c', command], {
      cwd: root,
      encoding: 'utf8',
    });
  const complete = run();
  assert.equal(complete.status, 0, complete.stderr);
  const validNewVideo = await readFile(newVideo);
  await writeFile(newVideo, Buffer.alloc(validNewVideo.length));
  const badNewVideo = run();
  assert.notEqual(badNewVideo.status, 0);
  assert.match(badNewVideo.stderr, /landing-route\.ru\.mp4: SHA256 differs/u);
  await writeFile(newVideo, validNewVideo);
  await checkRussianDefaultMismatch(siteRoot, run);

  const first = GUIDE_VIDEOS[0]!;
  const firstManifestPath = resolve(root, first.manifest);
  const firstManifestBytes = await readFile(firstManifestPath);
  const firstManifestRaw: unknown = JSON.parse(firstManifestBytes.toString('utf8'));
  assert.ok(isRecord(firstManifestRaw));
  const firstLocalized = recordField(firstManifestRaw, 'localized');
  const firstEnglish = recordField(firstLocalized, 'en');
  assert.ok(firstEnglish?.video && firstEnglish.captions);
  delete firstEnglish.captions;
  await writeJson(firstManifestPath, firstManifestRaw);
  const missingVariantCaptions = run();
  assert.notEqual(missingVariantCaptions.status, 0);
  assert.match(missingVariantCaptions.stderr, /must have a verified captions pin/u);
  await writeFile(firstManifestPath, firstManifestBytes);
  const firstFile = 'guide-0.mp4';
  await checkPublishedFirstRender(resolve(guideMedia, firstFile), guideBytes.get(firstFile)!, run);
  const firstOutput = resolve(root, GUIDE_VIDEO_DIR, firstFile);
  const missing = await rm(firstOutput).then(() => run());
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /guide-0\.mp4/u);
  const originalVideo = guideBytes.get(firstFile);
  assert.ok(originalVideo);
  await writeFile(firstOutput, Buffer.alloc(originalVideo.length, 0));
  const corrupt = run();
  assert.notEqual(corrupt.status, 0);
  assert.match(corrupt.stderr, /SHA256 differs/u);
  await writeFile(firstOutput, 'truncated');
  const truncated = run();
  assert.notEqual(truncated.status, 0);
  assert.match(truncated.stderr, /size differs/u);
  await writeFile(firstOutput, originalVideo);

  const firstManifest = await readVideoManifest(root, first);
  const firstTracks = localizedTrackPaths(first, 'en', firstManifest);
  const firstTrackOutput = resolve(guideMedia, basename(firstTracks.vtt));
  const originalTrack = await readFile(firstTrackOutput);
  await writeFile(firstTrackOutput, Buffer.alloc(originalTrack.length));
  const badTrack = run();
  assert.notEqual(badTrack.status, 0);
  assert.match(badTrack.stderr, /SHA256 differs from/u);
  await writeFile(firstTrackOutput, originalTrack);
  assert.equal(run().status, 0);
  const firstHebrew = hebrewTrackPaths(first);
  const firstHebrewOutput = resolve(guideMedia, basename(firstHebrew.vtt));
  const validHebrewTrack = await readFile(firstHebrewOutput);
  await writeFile(firstHebrewOutput, Buffer.alloc(validHebrewTrack.length));
  const badHebrewTrack = run();
  assert.notEqual(badHebrewTrack.status, 0);
  assert.match(badHebrewTrack.stderr, /differs from/u);
  await writeFile(firstHebrewOutput, validHebrewTrack);

  const landingPage = resolve(siteRoot, 'he/index.html');
  const validLanding = await readFile(landingPage, 'utf8');
  const captionSource =
    'src="../media/guides/assets/video/course-films/landing-route/en-audio.he.vtt"';
  const chapterSource = `src="../media/landing-route/${hebrewTrackFiles[1]}"`;
  const swappedLanding = validLanding
    .replace(captionSource, 'src="__HEBREW_TRACK_SWAP__"')
    .replace(chapterSource, captionSource)
    .replace('src="__HEBREW_TRACK_SWAP__"', chapterSource);
  await writeFile(landingPage, swappedLanding);
  assert.notEqual(run().status, 0, 'landing captions and chapters cannot be swapped');
  await writeFile(landingPage, validLanding);
  assert.equal(run().status, 0);
  process.stdout.write('Shared guide media and EN/RU/HE tracks verified.\n');
});
