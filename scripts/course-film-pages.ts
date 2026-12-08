import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

import { CAPTION_LANGUAGES } from './caption-delivery.ts';
import { courseFilmChapters } from './course-film-chapters.ts';
import { packageFilm } from './course-film-hls.ts';
import { HLS_LIBRARY } from './film-source.ts';
import {
  COURSE_FILM_MEDIA,
  COURSE_FILM_VOICES,
  filmAsset,
  filmChaptersId,
  filmPreview,
  filmSupportingAssets,
  filmVideo,
  readCourseFilms,
  type CourseFilm,
  type CourseFilmLocale,
} from './course-film-catalog.ts';
import { mapKey } from './guide-video.ts';
import { LANDING_VIDEO } from './landing-video.ts';
import { defaultCourseVoice, type PilotFilm, type Voice } from './pilot-video-manifest.ts';
import { GUIDE_VIDEO_DIR, verifyVideoAsset } from './video-manifest.ts';

export const COURSE_FILM_DATA = 'course-film-editions';
export const COURSE_FILM_PLAYER = 'course-film-audio.js';

export function courseFilmBase(page: string, media: string): string {
  const path = relative(dirname(page), media).replaceAll('\\', '/');
  return `${path.startsWith('.') ? '' : './'}${path}/`;
}

export function courseFilmPlayer(film: CourseFilm, base: string): PilotFilm {
  const edition = (voice: Voice) => {
    const { captions } = film.editions[voice];
    return {
      video: base + filmVideo(film, voice),
      captions: {
        en: base + filmAsset(film, captions.en),
        ru: base + filmAsset(film, captions.ru),
        he: base + filmAsset(film, captions.he),
      },
    };
  };
  return {
    selector: film.selector,
    poster: base + filmAsset(film, film.poster),
    editions: { en: edition('en'), ru: edition('ru') },
  };
}

const safeJson = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');
const setAttribute = (tag: string, name: string, value: string): string => {
  const attribute = new RegExp(` ${name}="[^"]*"`, 'u');
  return attribute.test(tag)
    ? tag.replace(attribute, () => ` ${name}="${value}"`)
    : tag.replace(/>$/u, ` ${name}="${value}">`);
};

async function configureGuide(
  root: string,
  html: string,
  film: CourseFilm,
  locale: CourseFilmLocale,
): Promise<string> {
  assert.ok(film.guide);
  const id = filmChaptersId(film.guide);
  const config = new RegExp(`(<script[^>]+id="${id}"[^>]*>)([\\s\\S]*?)(</script>)`, 'u');
  assert.match(html, config, `Missing ${locale} player for ${film.name}`);
  const voice = defaultCourseVoice(locale);
  const tracks = film.editions[voice].captions;
  const localized = await courseFilmChapters(root, film, locale);
  return html.replace(config, (_full, opening: string, original: string, closing: string) => {
    let tag = setAttribute(opening, 'data-file', filmVideo(film, voice));
    tag = setAttribute(tag, 'data-poster', filmAsset(film, film.poster));
    tag = setAttribute(tag, 'data-vtt', filmAsset(film, tracks[locale]));
    for (const lang of CAPTION_LANGUAGES)
      tag = setAttribute(tag, `data-vtt-${lang}`, filmAsset(film, tracks[lang]));
    return tag + (localized === undefined ? original : safeJson(localized)) + closing;
  });
}

function configureLanding(html: string, player: PilotFilm, voice: Voice): string {
  const figure = /<figure class="hero-media">[\s\S]*?<\/figure>/u;
  const edition = player.editions[voice];
  assert.ok(edition && figure.test(html), 'Missing landing player');
  return html.replace(figure, (markup) =>
    markup
      .replace(/<video\b[^>]*>/u, (tag) => setAttribute(tag, 'poster', player.poster))
      .replace(/<source\b[^>]*>/u, (tag) => setAttribute(tag, 'src', edition.video))
      .replace(
        /<track kind="subtitles" srclang="(en|ru|he)"[^>]*>/gu,
        (tag, lang: keyof typeof edition.captions) =>
          setAttribute(tag, 'src', edition.captions[lang]),
      ),
  );
}

export function courseFilmPages(films: readonly CourseFilm[]): Map<string, CourseFilm[]> {
  const pages = new Map<string, CourseFilm[]>();
  for (const film of films) {
    const routes = CAPTION_LANGUAGES.map(
      (locale) => `${locale}/${film.guide?.page ?? LANDING_VIDEO.page}`,
    );
    if (!film.guide) routes.push(LANDING_VIDEO.page);
    for (const route of routes) pages.set(route, [...(pages.get(route) ?? []), film]);
  }
  return pages;
}

export const filmSources = (root: string, film: CourseFilm): Record<Voice, string> => ({
  en: resolve(root, GUIDE_VIDEO_DIR, film.editions.en.video.file),
  ru: resolve(root, GUIDE_VIDEO_DIR, film.editions.ru.video.file),
});

/** hls.js for browsers without their own HLS player, with its licence beside it. */
async function copyHlsLibrary(media: string): Promise<void> {
  const library = dirname(fileURLToPath(import.meta.resolve('hls.js/package.json')));
  await copyFile(resolve(library, 'dist/hls.min.mjs'), resolve(media, HLS_LIBRARY));
  await copyFile(resolve(library, 'LICENSE'), resolve(media, `${HLS_LIBRARY}.LICENSE.txt`));
}

async function copyCourseFilm(media: string, root: string, film: CourseFilm): Promise<void> {
  await mkdir(resolve(media, 'course-films', film.name), { recursive: true });
  for (const voice of COURSE_FILM_VOICES) {
    const asset = film.editions[voice].video;
    const bytes = await readFile(resolve(root, GUIDE_VIDEO_DIR, asset.file));
    verifyVideoAsset(bytes, asset);
    if (!film.delivery) await writeFile(resolve(media, filmVideo(film, voice)), bytes);
  }
  if (film.delivery) await packageFilm(film, filmSources(root, film), media);
  for (const asset of filmSupportingAssets(film)) {
    const bytes = await readFile(resolve(film.source, asset.file));
    verifyVideoAsset(bytes, asset);
    await writeFile(resolve(media, filmAsset(film, asset)), bytes);
  }
}

export async function addCourseFilmEditions(output: string, root: string): Promise<void> {
  const films = await readCourseFilms(root);
  const media = resolve(output, COURSE_FILM_MEDIA);
  for (const film of films) await copyCourseFilm(media, root, film);
  if (films.some((film) => film.delivery)) await copyHlsLibrary(media);
  await build({
    entryPoints: [resolve(import.meta.dirname, 'pilot-video-client.ts')],
    bundle: true,
    outfile: resolve(media, COURSE_FILM_PLAYER),
    format: 'esm',
  });
  const mapPreviews = new Map(
    films.flatMap((film) => (film.guide ? [[mapKey(film.guide), film] as const] : [])),
  );
  for (const [route, onPage] of courseFilmPages(films)) {
    const page = resolve(output, route);
    const locale = CAPTION_LANGUAGES.find((language) => route.startsWith(`${language}/`)) ?? 'en';
    const voice = defaultCourseVoice(locale);
    const base = courseFilmBase(page, media);
    let html = await readFile(page, 'utf8');
    for (const film of onPage) {
      html = film.guide
        ? await configureGuide(root, html, film, locale)
        : configureLanding(html, courseFilmPlayer(film, base), voice);
    }
    if (route.endsWith('/guides/index.html') || route.endsWith('/guides/intent.html')) {
      html = html.replace(
        /<li data-film="([^"]+)" data-src="[^"]+"[^>]*>/gu,
        (tag, key: string) => {
          const film = mapPreviews.get(key);
          return film ? setAttribute(tag, 'data-src', base + filmPreview(film, voice)) : tag;
        },
      );
    }
    const config = safeJson(onPage.map((film) => courseFilmPlayer(film, base)));
    const script = `<script type="application/json" id="${COURSE_FILM_DATA}">${config}</script><script type="module" src="${base}${COURSE_FILM_PLAYER}"></script>`;
    assert.ok(html.includes('</body>'), `${route}: missing body`);
    await writeFile(
      page,
      html.replace('</body>', () => `${script}</body>`),
    );
  }
}
