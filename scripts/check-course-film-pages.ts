import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { CAPTION_LANGUAGES } from './caption-delivery.ts';
import { readChapters } from '../docs/pages/sdlc-development/guides/assets/video/chapters.ts';
import {
  COURSE_FILM_MEDIA,
  COURSE_FILM_VOICES,
  filmAsset,
  filmChaptersId,
  filmSupportingAssets,
  filmVideo,
  type CourseFilm,
  type CourseFilmLocale,
} from './course-film-catalog.ts';
import {
  COURSE_FILM_DATA,
  COURSE_FILM_PLAYER,
  courseFilmBase,
  courseFilmPages,
  filmSources,
} from './course-film-pages.ts';
import { checkPackagedFilm } from './course-film-hls.ts';
import { HLS_LIBRARY } from './film-source.ts';
import { defaultCourseVoice, parsePilotFilm, type PilotFilm } from './pilot-video-manifest.ts';
import { verifyVideoAsset } from './video-manifest.ts';

async function directoryBytes(directory: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) total += await directoryBytes(path);
    else {
      assert.ok(entry.isFile(), `Unexpected Pages artifact entry: ${path}`);
      total += (await stat(path)).size;
    }
  }
  return total;
}

// GitHub Pages publishes a site of at most 1 GB. Sizes are decimal: 1 GB = 10^9 bytes, 1 MB = 10^6 bytes.
export const PAGES_LIMIT_BYTES = 1_000_000_000;
// Above this size the build still passes but warns, so the next films or languages are planned ahead.
export const PAGES_WARNING_BYTES = 950_000_000;

const megabytes = (bytes: number): string => (bytes / 1_000_000).toFixed(1);

export function siteSizeWarning(bytes: number, warnAt = PAGES_WARNING_BYTES): string | undefined {
  if (bytes <= warnAt) return undefined;
  return `::warning title=GitHub Pages size::dist/site is ${megabytes(bytes)} MB, above the ${megabytes(warnAt)} MB warning threshold. GitHub Pages publishes at most ${megabytes(PAGES_LIMIT_BYTES)} MB.\n`;
}

export async function checkSiteSize(
  output: string,
  {
    warnAt = PAGES_WARNING_BYTES,
    limit = PAGES_LIMIT_BYTES,
    write = (text: string): unknown => process.stdout.write(text),
  }: { warnAt?: number; limit?: number; write?: (text: string) => unknown } = {},
): Promise<number> {
  const bytes = await directoryBytes(output);
  write(`dist/site bytes: ${bytes} (${megabytes(bytes)} MB)\n`);
  const warning = siteSizeWarning(bytes, warnAt);
  if (warning) write(warning);
  assert.ok(bytes <= limit, `Pages artifact exceeds 1 GB: ${bytes} bytes`);
  return bytes;
}

async function checkBuiltFilm(media: string, root: string, film: CourseFilm): Promise<void> {
  const sources = filmSources(root, film);
  for (const voice of COURSE_FILM_VOICES) {
    const entry = film.editions[voice].video;
    const path = film.delivery ? sources[voice] : resolve(media, filmVideo(film, voice));
    verifyVideoAsset(await readFile(path), entry);
  }
  if (!film.delivery) return;
  await checkPackagedFilm(film, sources, media);
  assert.ok((await stat(resolve(media, HLS_LIBRARY))).isFile());
  const merged = await readdir(resolve(media, 'course-films', film.name));
  for (const voice of COURSE_FILM_VOICES)
    assert.ok(
      !merged.some((name) => name.endsWith(film.editions[voice].video.file)),
      `${film.name}: the merged MP4 is still in the site`,
    );
}

async function checkBuiltAssets(media: string, root: string, film: CourseFilm): Promise<void> {
  await checkBuiltFilm(media, root, film);
  for (const asset of filmSupportingAssets(film))
    verifyVideoAsset(await readFile(resolve(media, filmAsset(film, asset))), asset);
}

async function checkGuideChapters(
  root: string,
  film: CourseFilm,
  locale: CourseFilmLocale,
  contents: string,
) {
  assert.ok(film.guide && film.chapters);
  const expected = await readFile(
    resolve(film.source, film.chapters[locale === 'ru' ? 'en' : locale].file),
    'utf8',
  );
  if (locale !== 'ru') {
    assert.deepEqual(
      JSON.parse(contents),
      JSON.parse(expected),
      `Wrong chapters in ${film.name} (${locale})`,
    );
    return;
  }
  const labels = readChapters(await readFile(resolve(root, film.guide.chapters), 'utf8'));
  const timeline = readChapters(expected);
  const actual = readChapters(contents);
  assert.ok(labels && timeline && actual, `${film.name}: invalid RU chapter configuration`);
  const chapterLabels = ({ n, title, step, pageStep }: (typeof actual)[number]) => [
    n,
    title,
    step,
    pageStep,
  ];
  const marks = ({ n, start, speechStart, end }: (typeof actual)[number]) => [
    n,
    start,
    speechStart,
    end,
  ];
  assert.deepEqual(
    actual.map(chapterLabels),
    labels.map(chapterLabels),
    `${film.name}: wrong RU chapter labels`,
  );
  assert.deepEqual(actual.map(marks), timeline.map(marks), `${film.name}: wrong RU chapter timing`);
}

export async function checkGuideFilmConfig(
  html: string,
  sourceRoot: string,
  film: CourseFilm,
  locale: CourseFilmLocale,
): Promise<void> {
  assert.ok(film.guide);
  const id = filmChaptersId(film.guide);
  const config = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`, 'u'));
  assert.ok(config?.[0] && config[1], `No guide player for ${film.name} (${locale})`);
  const voice = defaultCourseVoice(locale);
  assert.ok(config[0].includes(`data-file="${filmVideo(film, voice)}"`), film.name);
  assert.ok(config[0].includes(`data-poster="${filmAsset(film, film.poster)}"`), film.name);
  const { captions } = film.editions[voice];
  assert.ok(config[0].includes(`data-vtt="${filmAsset(film, captions[locale])}"`), film.name);
  for (const lang of CAPTION_LANGUAGES)
    assert.ok(
      config[0].includes(`data-vtt-${lang}="${filmAsset(film, captions[lang])}"`),
      film.name,
    );
  if (film.chapters) await checkGuideChapters(sourceRoot, film, locale, config[1]);
}

function checkPlayer(player: PilotFilm, film: CourseFilm, base: string): void {
  assert.equal(player.selector, film.selector);
  assert.equal(player.poster, base + filmAsset(film, film.poster));
  for (const voice of COURSE_FILM_VOICES) {
    const edition = player.editions[voice];
    assert.ok(edition, `${film.name}: missing ${voice} audio`);
    assert.equal(edition.video, base + filmVideo(film, voice));
    for (const lang of CAPTION_LANGUAGES)
      assert.equal(
        edition.captions[lang],
        base + filmAsset(film, film.editions[voice].captions[lang]),
      );
  }
}

async function checkPlayerPages(output: string, media: string, films: readonly CourseFilm[]) {
  for (const [route, onPage] of courseFilmPages(films)) {
    const page = resolve(output, route);
    const html = await readFile(page, 'utf8');
    const base = courseFilmBase(page, media);
    assert.ok(
      html.includes(`<script type="module" src="${base}${COURSE_FILM_PLAYER}"></script>`),
      route,
    );
    assert.ok(!html.includes('/__film-pilot/'), route);
    const config = html.match(
      new RegExp(`<script type="application/json" id="${COURSE_FILM_DATA}">(.*?)</script>`, 'u'),
    )?.[1];
    assert.ok(config, route);
    const entries: unknown = JSON.parse(config);
    assert.ok(Array.isArray(entries) && entries.length === onPage.length, route);
    for (const [index, film] of onPage.entries())
      checkPlayer(parsePilotFilm(entries[index]), film, base);
  }
}

export async function checkCourseFilmPages(
  output: string,
  films: readonly CourseFilm[],
  root = process.cwd(),
): Promise<void> {
  const media = resolve(output, COURSE_FILM_MEDIA);
  assert.ok((await stat(resolve(media, COURSE_FILM_PLAYER))).isFile());
  for (const film of films) await checkBuiltAssets(media, root, film);
  await checkPlayerPages(output, media, films);
  process.stdout.write(
    `Course film editions verified: ${films.length * 2} MP4 with full SHA-256 (${films.filter((film) => film.delivery).length} film(s) as one picture and two voices), posters, tracks and player routes.\n`,
  );
}
