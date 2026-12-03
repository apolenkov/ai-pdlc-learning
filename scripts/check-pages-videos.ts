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
  locale: 'en' | 'ru',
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
const checkGuide = async (spec: (typeof GUIDE_VIDEOS)[number], locale: 'en' | 'ru') => {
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
  const tracks = localizedTrackPaths(spec, locale, manifest);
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
    assert.equal(
      config.get('goal'),
      locale === 'en' ? (spec.extra.goalEn ?? spec.extra.goal) : spec.extra.goal,
    );
  }
  assert.ok(
    html.includes('../../media/guides/assets/video/guide-video.js'),
    `${page} does not load the shared player`,
  );
  await checkGuideMapLinks(spec, locale, video);
};

for (const spec of GUIDE_VIDEOS) {
  for (const locale of ['en', 'ru'] as const) await checkGuide(spec, locale);
  process.stdout.write(`Shared guide media and EN/RU player tracks verified: ${spec.page}\n`);
}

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
const rootLanding = await readFile(resolve(outputRoot, LANDING_VIDEO.page), 'utf8');
assert.ok(
  rootLanding.includes(`./media/landing-route/${landingManifest.localized?.en?.video?.file}`),
);
process.stdout.write('Shared landing media and root/EN/RU player tracks verified.\n');
