import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import {
  GUIDE_VIDEOS,
  localizedTrackPaths,
  mapKey,
  readVideoManifest,
  verifyVideoAsset,
} from './guide-video.ts';
import { LANDING_VIDEO, readLandingVideoManifest } from './landing-video.ts';
import { findTranslation } from './i18n/core.ts';
import { hebrewDictionary } from './i18n/hebrew/catalogs.ts';

const sourceRoot = process.cwd();
const outputRoot = resolve(process.argv[2] || 'public');
const mediaRoot = resolve(outputRoot, 'media');
const sharedBytes = async (
  asset: { file: string; sha256: string; size: number },
  output: string,
) => {
  const bytes = await readFile(output);
  verifyVideoAsset(bytes, asset);
  return bytes;
};
const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const hebrewGuideMaps = new Set<string>();
const playerConfig = (html: string, file: string): Map<string, string> => {
  const escaped = escape(file);
  const match = html.match(
    new RegExp(
      `<script[^>]*id="guide-video-chapters(?:-[^" ]+)?"[^>]*data-file="${escaped}"[^>]*>`,
      'u',
    ),
  );
  assert.ok(match, `No player config found for ${file}`);
  return new Map(
    [...match[0].matchAll(/data-([a-z-]+)="([^"]*)"/gu)].map(([, key, value]) => [key!, value!]),
  );
};
const checkGuideMapLinks = async (
  spec: (typeof GUIDE_VIDEOS)[number],
  locale: 'en' | 'ru' | 'he',
  video: { file: string },
) => {
  let hasMapLink = false;
  for (const mapName of ['guides/index.html', 'guides/intent.html']) {
    const mapPage = resolve(outputRoot, locale, mapName);
    const mapHtml = await readFile(mapPage, 'utf8');
    const row = mapHtml.match(
      new RegExp(`<li data-film="${escape(mapKey(spec))}" data-src="([^"]+)"`, 'u'),
    );
    if (!row?.[1]) continue;
    if (locale === 'he') hebrewGuideMaps.add(mapName);
    hasMapLink = true;
    assert.equal(
      resolve(dirname(mapPage), row[1]),
      resolve(mediaRoot, 'guides/assets/video', video.file),
      `${mapPage} points the map preview at the wrong shared media file`,
    );
  }
  if (spec.page !== 'guides/index.html' && spec.page !== 'guides/intent.html')
    assert.ok(hasMapLink, `No localized course map link for ${video.file}`);
};
const hebrewTrackPaths = (spec: (typeof GUIDE_VIDEOS)[number]) => ({
  vtt: spec.vtt.replace(/\.vtt$/u, '.he.vtt'),
  chapters: spec.chapters.replace(/\.chapters\.json$/u, '.chapters.he.json'),
});

const playerGoal = (spec: (typeof GUIDE_VIDEOS)[number], locale: 'en' | 'ru' | 'he'): string => {
  if (!spec.extra) return '';
  if (locale === 'en') return spec.extra.goalEn ?? spec.extra.goal;
  if (locale === 'he')
    return (
      findTranslation(spec.extra.goal, hebrewDictionary(spec.page, sourceRoot)) ?? spec.extra.goal
    );
  return spec.extra.goal;
};

const checkGuide = async (spec: (typeof GUIDE_VIDEOS)[number], locale: 'en' | 'ru' | 'he') => {
  const manifest = await readVideoManifest(sourceRoot, spec);
  if (locale === 'en' && manifest.localized?.en?.video) {
    assert.ok(
      manifest.localized.en.captions,
      `English video ${manifest.localized.en.video.file} must have a verified captions pin`,
    );
  }
  const video = locale === 'en' ? (manifest.localized?.en?.video ?? manifest) : manifest;
  const mediaDir = resolve(mediaRoot, 'guides/assets/video');
  await sharedBytes(video, resolve(mediaDir, video.file));
  const tracks =
    locale === 'he' ? hebrewTrackPaths(spec) : localizedTrackPaths(spec, locale, manifest);
  for (const sourceTrack of [tracks.vtt, tracks.chapters]) {
    const output = resolve(mediaDir, basename(sourceTrack));
    const bytes = await readFile(output);
    if (
      sourceTrack === tracks.vtt &&
      locale === 'en' &&
      manifest.localized?.en?.video &&
      manifest.localized.en.captions
    )
      verifyVideoAsset(bytes, manifest.localized.en.captions);
    assert.deepEqual(
      bytes,
      await readFile(resolve(sourceRoot, sourceTrack)),
      `${output} differs from ${sourceTrack}`,
    );
  }
  const page = resolve(outputRoot, locale, spec.page);
  const html = await readFile(page, 'utf8');
  const config = playerConfig(html, video.file);
  assert.equal(config.get('file'), video.file);
  assert.equal(config.get('vtt'), basename(tracks.vtt));
  assert.equal(config.get('asset-base'), '../../media/guides/assets/video/');
  if (spec.extra) {
    assert.equal(config.get('goal'), playerGoal(spec, locale));
  }
  assert.ok(
    html.includes('../../media/guides/assets/video/guide-video.js'),
    `${page} does not load the shared player`,
  );
  await checkGuideMapLinks(spec, locale, video);
};

for (const spec of GUIDE_VIDEOS) {
  for (const locale of ['en', 'ru', 'he'] as const) await checkGuide(spec, locale);
  process.stdout.write(`Shared guide media and EN/RU/HE player tracks verified: ${spec.page}\n`);
}
assert.ok(hebrewGuideMaps.has('guides/index.html'), 'HE course overview has no video links');
assert.ok(hebrewGuideMaps.has('guides/intent.html'), 'HE intent map has no video links');

const landingManifest = await readLandingVideoManifest(sourceRoot);
const landingSourceDir = dirname(resolve(sourceRoot, LANDING_VIDEO.manifest));
const landingTargetDir = resolve(mediaRoot, LANDING_VIDEO.outputDir.replace(/^media\//u, ''));
for (const locale of ['en', 'ru'] as const) {
  const captions =
    locale === 'en' ? landingManifest.localized?.en?.captions : landingManifest.tracks.captions;
  const chapters =
    locale === 'en' ? landingManifest.localized?.en?.chapters : landingManifest.tracks.chapters;
  const video = locale === 'en' ? landingManifest.localized?.en?.video : landingManifest;
  assert.ok(captions && chapters, `Missing ${locale} landing tracks`);
  assert.ok(video, 'Missing English landing audio variant');
  await sharedBytes(video, resolve(landingTargetDir, video.file));
  for (const track of [captions, chapters]) {
    const output = resolve(landingTargetDir, track.file);
    const bytes = await readFile(output);
    verifyVideoAsset(bytes, track);
    assert.deepEqual(
      bytes,
      await readFile(resolve(landingSourceDir, track.file)),
      `${output} differs from source`,
    );
  }
  const page = resolve(outputRoot, locale, LANDING_VIDEO.page);
  const html = await readFile(page, 'utf8');
  assert.ok(
    html.includes(`../media/landing-route/${video.file}`),
    `${page} does not display ${video.file}`,
  );
  assert.ok(
    html.includes(`../media/landing-route/${captions.file}`),
    `${page} does not display ${captions.file}`,
  );
}
const hebrewLandingTracks = [
  landingManifest.tracks.captions.file.replace(/\.vtt$/u, '.he.vtt'),
  landingManifest.tracks.chapters.file.replace(/\.vtt$/u, '.he.vtt'),
];
const hebrewLandingPage = resolve(outputRoot, 'he', LANDING_VIDEO.page);
const hebrewLandingHtml = await readFile(hebrewLandingPage, 'utf8');
const hebrewLandingFigure = hebrewLandingHtml.match(
  /<figure class="hero-media">[\s\S]*?<\/figure>/u,
)?.[0];
assert.ok(hebrewLandingFigure, `${hebrewLandingPage} has no localized landing player`);
await sharedBytes(landingManifest, resolve(landingTargetDir, landingManifest.file));
assert.ok(hebrewLandingFigure.includes(`../media/landing-route/${landingManifest.file}`));
assert.match(
  hebrewLandingFigure,
  new RegExp(
    `<track kind="captions" srclang="he" label="כתוביות בעברית" [^>]*src="../media/landing-route/${escape(hebrewLandingTracks[0]!)}" default>`,
    'u',
  ),
);
assert.match(
  hebrewLandingFigure,
  new RegExp(
    `<track kind="chapters" srclang="he" label="פרקים" [^>]*src="../media/landing-route/${escape(hebrewLandingTracks[1]!)}">`,
    'u',
  ),
);
for (const file of hebrewLandingTracks) {
  const source = resolve(landingSourceDir, file);
  const output = resolve(landingTargetDir, file);
  const bytes = await readFile(source);
  assert.deepEqual(await readFile(output), bytes, `${output} differs from ${source}`);
}
const rootLanding = await readFile(resolve(outputRoot, LANDING_VIDEO.page), 'utf8');
assert.ok(
  rootLanding.includes(`./media/landing-route/${landingManifest.localized?.en?.video?.file}`),
);
process.stdout.write('Shared landing media and root/EN/RU player tracks verified.\n');
