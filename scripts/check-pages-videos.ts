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
import { CAPTION_LANGUAGES, readCaptionPins, type CaptionLanguage } from './caption-delivery.ts';
import { LANDING_VIDEO, readLandingVideoManifest } from './landing-video.ts';
import { filmAsset, filmVideo, readCourseFilms, type CourseFilm } from './course-film-catalog.ts';
import {
  checkCourseFilmPages,
  checkGuideFilmConfig,
  checkSiteSize,
} from './check-course-film-pages.ts';
import { findTranslation } from './i18n/core.ts';
import { hebrewDictionary } from './i18n/hebrew/catalogs.ts';

const sourceRoot = process.cwd();
const outputRoot = resolve(process.argv[2] || 'public');
const mediaRoot = resolve(outputRoot, 'media');
await checkSiteSize(outputRoot);
const films = await readCourseFilms(sourceRoot);
const sharedBytes = async (
  asset: { file: string; sha256: string; size: number },
  output: string,
) => {
  const bytes = await readFile(output);
  verifyVideoAsset(bytes, asset);
  return bytes;
};
const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const captionPins = await readCaptionPins(sourceRoot);
const checkDeliveryTracks = async (digest: string, mediaDir: string) => {
  if (!captionPins) return undefined;
  const pins = captionPins[digest];
  assert.ok(pins, `No published captions for ${digest}`);
  for (const lang of CAPTION_LANGUAGES)
    await sharedBytes(pins[lang], resolve(mediaDir, pins[lang].file));
  return pins;
};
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

const checkLegacyGuideAssets = async (
  spec: (typeof GUIDE_VIDEOS)[number],
  locale: 'en' | 'ru' | 'he',
  mediaDir: string,
) => {
  const manifest = await readVideoManifest(sourceRoot, spec);
  if (locale === 'en' && manifest.localized?.en?.video) {
    assert.ok(
      manifest.localized.en.captions,
      `English video ${manifest.localized.en.video.file} must have a verified captions pin`,
    );
  }
  const video = locale === 'en' ? (manifest.localized?.en?.video ?? manifest) : manifest;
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
  return { video, tracks };
};

const checkGuide = async (
  spec: (typeof GUIDE_VIDEOS)[number],
  locale: 'en' | 'ru' | 'he',
  film: CourseFilm,
) => {
  const mediaDir = resolve(mediaRoot, 'guides/assets/video');
  const { video, tracks } = await checkLegacyGuideAssets(spec, locale, mediaDir);
  const page = resolve(outputRoot, locale, spec.page);
  const html = await readFile(page, 'utf8');
  const publishedFile = locale === 'ru' ? video.file : filmVideo(film, 'en');
  const config = playerConfig(html, publishedFile);
  const pins = await checkDeliveryTracks(video.sha256, mediaDir);
  if (locale === 'ru') {
    assert.equal(config.get('vtt'), basename(tracks.vtt));
    if (pins) {
      for (const lang of CAPTION_LANGUAGES)
        assert.equal(config.get(`vtt-${lang}`), pins[lang].file);
    }
  } else {
    await checkGuideFilmConfig(html, mediaDir, film, locale);
  }

  assert.equal(config.get('asset-base'), '../../media/guides/assets/video/');
  if (spec.extra) {
    assert.equal(config.get('goal'), playerGoal(spec, locale));
  }
  assert.ok(
    html.includes('../../media/guides/assets/video/guide-video.js'),
    `${page} does not load the shared player`,
  );
  await checkGuideMapLinks(spec, locale, { file: publishedFile });
};

for (const spec of GUIDE_VIDEOS) {
  const film = films.find((entry) => entry.guide === spec);
  assert.ok(film, spec.page);
  for (const locale of ['en', 'ru', 'he'] as const) await checkGuide(spec, locale, film);
  process.stdout.write(`Shared guide media and EN/RU/HE player tracks verified: ${spec.page}\n`);
}
assert.ok(hebrewGuideMaps.has('guides/index.html'), 'HE course overview has no video links');
assert.ok(hebrewGuideMaps.has('guides/intent.html'), 'HE intent map has no video links');

const landingManifest = await readLandingVideoManifest(sourceRoot);
const landingSourceDir = dirname(resolve(sourceRoot, LANDING_VIDEO.manifest));
const landingTargetDir = resolve(mediaRoot, LANDING_VIDEO.outputDir.replace(/^media\//u, ''));
const checkLandingMarkup = (
  figure: string,
  pins: Awaited<ReturnType<typeof checkDeliveryTracks>>,
  locale: CaptionLanguage,
  base: string,
  caption: string,
  chapter: string,
  captionBase = base,
) => {
  if (pins) {
    const tags = figure.match(/<track kind="subtitles"[^>]*>/gu) ?? [];
    assert.equal(tags.length, 3);
    for (const lang of CAPTION_LANGUAGES) {
      const tag: string | undefined = tags.find((entry) => entry.includes(`srclang="${lang}"`));
      assert.ok(
        tag?.includes(`src="${captionBase}${pins[lang].file}"`),
        `Landing ${locale}: missing ${lang}`,
      );
      assert.equal(tag?.endsWith(' default>'), lang === locale);
    }
  } else if (locale === 'he') {
    assert.ok(
      figure.includes(
        `<track kind="captions" srclang="he" label="כתוביות בעברית" src="${base}${caption}" default>`,
      ),
    );
  } else {
    assert.ok(figure.includes(`src="${base}${caption}"`));
  }
  if (locale === 'he') {
    assert.ok(
      figure.includes(`<track kind="chapters" srclang="he" label="פרקים" src="${base}${chapter}">`),
    );
  } else if (pins) {
    assert.ok(figure.includes(`src="${base}${chapter}"`));
  }
};

const oldLandingAssets = (locale: CaptionLanguage) => {
  const english = landingManifest.localized?.en;
  const video = locale === 'en' ? english?.video : landingManifest;
  const captions = locale === 'en' ? english?.captions : landingManifest.tracks.captions;
  const chapters = locale === 'en' ? english?.chapters : landingManifest.tracks.chapters;
  assert.ok(video && captions && chapters, `Missing ${locale} landing assets`);
  return { video, captions, chapters };
};

const landingEdition = (figure: string, atRoot: boolean) => {
  const film = films.find((entry) => !entry.guide);
  assert.ok(film, 'Landing film missing from catalog');
  const base = `${atRoot ? './' : '../'}media/guides/assets/video/`;
  const sources = [...figure.matchAll(/<source\b[^>]*\bsrc="([^"]+)"[^>]*>/gu)];
  assert.deepEqual(
    sources.map((entry) => entry[1]),
    [base + filmVideo(film, 'en')],
  );
  assert.ok(figure.includes(`poster="${base + filmAsset(film, film.poster)}"`));
  const { captions } = film.editions.en;
  const pin = (lang: CaptionLanguage) => ({
    ...captions[lang],
    file: filmAsset(film, captions[lang]),
  });
  return { base, captions: { en: pin('en'), ru: pin('ru'), he: pin('he') } };
};

const checkLanding = async (locale: CaptionLanguage, atRoot = false) => {
  const { video, captions, chapters } = oldLandingAssets(locale);
  const page = resolve(outputRoot, atRoot ? '' : locale, LANDING_VIDEO.page);
  const html = await readFile(page, 'utf8');
  const pins = await checkDeliveryTracks(video.sha256, landingTargetDir);
  const figure =
    html.match(/<figure class="hero-media">[\s\S]*?<\/figure>/u)?.[0] ??
    (!pins && locale !== 'he' ? html : undefined);
  assert.ok(figure, `${page} has no localized landing player`);
  const base = atRoot ? './media/landing-route/' : '../media/landing-route/';
  const edition = locale === 'ru' ? undefined : landingEdition(figure, atRoot);
  if (!edition) assert.ok(figure.includes(`src="${base + video.file}"`));
  await sharedBytes(video, resolve(landingTargetDir, video.file));
  const selected = (file: string) => (locale === 'he' ? file.replace(/\.vtt$/u, '.he.vtt') : file);
  checkLandingMarkup(
    figure,
    edition?.captions ?? pins,
    locale,
    base,
    selected(captions.file),
    selected(chapters.file),
    edition?.base,
  );
  for (const track of [chapters, ...(!pins ? [captions] : [])]) {
    const file = selected(track.file);
    const output = await readFile(resolve(landingTargetDir, file));
    if (locale !== 'he') verifyVideoAsset(output, track);
    assert.deepEqual(output, await readFile(resolve(landingSourceDir, file)), file);
  }
};

for (const locale of CAPTION_LANGUAGES) await checkLanding(locale);
await checkLanding('en', true);
process.stdout.write('Shared landing media and root/EN/RU/HE player tracks verified.\n');

await checkCourseFilmPages(outputRoot, films);
