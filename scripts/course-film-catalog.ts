import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import { CAPTION_LANGUAGES, type CaptionLanguage } from './caption-delivery.ts';
import { GUIDE_VIDEOS } from './guide-video.ts';
import type { VideoSpec } from './guide-video-spec.ts';
import { LANDING_VIDEO } from './landing-video.ts';
import { mediaUrl } from './media-release.ts';
import type { Voice } from './pilot-video-manifest.ts';
import { type LocalizedCaptionAsset, type VideoAsset } from './video-manifest.ts';

export const COURSE_FILM_MEDIA = 'media/guides/assets/video';
export const COURSE_FILM_VOICES = ['en', 'ru'] as const;
type Pin = LocalizedCaptionAsset;
type Edition = { video: VideoAsset; captions: Record<CaptionLanguage, Pin> };
export type CourseFilm = {
  name: string;
  source: string;
  selector: string;
  poster: Pin;
  editions: Record<Voice, Edition>;
  chapters?: Record<'en' | 'he', Pin>;
  guide?: VideoSpec;
  /** One picture and two voices as HLS instead of two MP4 files with the same picture. */
  delivery?: 'hls';
};
export type CourseFilmLocale = CaptionLanguage;

export const filmAsset = (film: CourseFilm, pin: Pin): string =>
  `course-films/${film.name}/${pin.file}`;
const short = (film: CourseFilm, voice: Voice): string =>
  film.editions[voice].video.sha256.slice(0, 12);
export const filmHlsNames = (film: CourseFilm) => ({
  picture: `${short(film, 'ru')}-picture`,
  preview: `${short(film, 'ru')}-preview`,
  voices: { ru: `${short(film, 'ru')}-voice-ru`, en: `${short(film, 'en')}-voice-en` },
});
/** What the player of one voice opens: the MP4 of the pair or the HLS playlist of that voice. */
export const filmVideo = (film: CourseFilm, voice: Voice): string => {
  const { file } = film.editions[voice].video;
  const name = film.delivery === 'hls' ? file.replace(/\.mp4$/u, '.m3u8') : file;
  return `course-films/${film.name}/${short(film, voice)}-${name}`;
};
/**
 * The silent preview on the course map. A split film gets a short plain MP4 from its middle: the fragmented
 * picture file states no total length, so Firefox misreads it and Chrome walks it fragment by fragment.
 */
export const filmPreview = (film: CourseFilm, voice: Voice): string =>
  film.delivery === 'hls'
    ? `course-films/${film.name}/${filmHlsNames(film).preview}.mp4`
    : filmVideo(film, voice);
export const filmChaptersId = (spec: VideoSpec): string =>
  `guide-video-chapters${spec.extra ? `-${spec.extra.id}` : ''}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function record(value: unknown): Record<string, unknown> {
  assert.ok(isRecord(value), 'Invalid course film object');
  return value;
}

function pin(value: unknown, filename: string): Pin {
  const { file, size, sha256 } = record(value);
  assert.equal(file, filename, 'Unexpected course film asset name');
  assert.ok(
    typeof size === 'number' && Number.isSafeInteger(size) && size > 0,
    `${filename}: missing size`,
  );
  assert.ok(
    typeof sha256 === 'string' && /^[a-f0-9]{64}$/u.test(sha256),
    `${filename}: invalid SHA-256`,
  );
  return { file: filename, size, sha256 };
}

function edition(value: unknown, name: string, voice: Voice): Edition {
  const data = record(value);
  const video = pin(data.video, `${name}.${voice}.mp4`);
  const tracks = record(data.captions);
  return {
    video: { ...video, url: mediaUrl(video.file, video.sha256) },
    captions: {
      en: pin(tracks.en, `${voice}-audio.en.vtt`),
      ru: pin(tracks.ru, `${voice}-audio.ru.vtt`),
      he: pin(tracks.he, `${voice}-audio.he.vtt`),
    },
  };
}

async function readFilm(root: string, manifest: string, guide?: VideoSpec): Promise<CourseFilm> {
  const folder = dirname(manifest);
  const name = basename(folder);
  const data = record(
    JSON.parse(await readFile(resolve(root, folder, 'course-film.json'), 'utf8')),
  );
  const editions = record(data.editions);
  assert.ok(
    typeof data.selector === 'string' &&
      /^(?:#[a-z0-9-]+|\.hero-media) video$/u.test(data.selector),
  );
  const chapters = data.chapters === undefined ? undefined : record(data.chapters);
  assert.ok(guide || !chapters, 'Landing chapters use the existing chapter tracks');
  const { delivery } = data;
  assert.ok(delivery === undefined || delivery === 'hls', `${name}: unknown delivery`);
  assert.ok(guide || !delivery, 'The landing player opens an MP4 pair only');
  return {
    name,
    selector: data.selector,
    source: resolve(root, folder, 'course-film'),
    poster: pin(data.poster, 'poster.jpg'),
    editions: { en: edition(editions.en, name, 'en'), ru: edition(editions.ru, name, 'ru') },
    ...(guide && { guide }),
    ...(delivery && { delivery }),
    ...(chapters && {
      chapters: {
        en: pin(chapters.en, 'chapters.en.json'),
        he: pin(chapters.he, 'chapters.he.json'),
      },
    }),
  };
}

export async function readCourseFilms(root: string): Promise<CourseFilm[]> {
  const films = [];
  for (const guide of GUIDE_VIDEOS) films.push(await readFilm(root, guide.manifest, guide));
  films.push(await readFilm(root, LANDING_VIDEO.manifest));
  assert.equal(new Set(films.map((film) => film.name)).size, films.length, 'Duplicate course film');
  return films;
}

export function filmSupportingAssets(film: CourseFilm): Pin[] {
  return [
    film.poster,
    ...COURSE_FILM_VOICES.flatMap((voice) =>
      CAPTION_LANGUAGES.map((lang) => film.editions[voice].captions[lang]),
    ),
    ...(film.chapters ? Object.values(film.chapters) : []),
  ];
}
