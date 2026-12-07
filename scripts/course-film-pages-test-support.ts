import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

import { CAPTION_LANGUAGES } from './caption-delivery.ts';
import {
  COURSE_FILM_MEDIA,
  COURSE_FILM_VOICES,
  filmVideo,
  readCourseFilms,
} from './course-film-catalog.ts';
import { addCourseFilmEditions } from './course-film-pages.ts';
import { GUIDE_VIDEO_DIR, sha256 } from './video-manifest.ts';

const run = promisify(execFile);

/** Two seconds of one picture with two different voices, as the published pairs are built. */
export async function makeFilmPair(dir: string): Promise<{ ru: string; en: string }> {
  const picture = ['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30:duration=2'];
  const codec = ['-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac'];
  const pair = { ru: resolve(dir, 'pair.ru.mp4'), en: resolve(dir, 'pair.en.mp4') };
  for (const [file, tone] of [
    [pair.ru, 440],
    [pair.en, 660],
  ] as const)
    await run('ffmpeg', [
      ...['-v', 'error', '-y', ...picture],
      ...['-f', 'lavfi', '-i', `sine=frequency=${tone}:sample_rate=48000:duration=2`],
      ...[...codec, '-shortest', file],
    ]);
  return pair;
}

export async function addCourseFilmFixture(
  source: string,
  root: string,
  site: string,
): Promise<string> {
  const films = await readCourseFilms(source);
  const cache = resolve(root, GUIDE_VIDEO_DIR);
  await mkdir(cache, { recursive: true });
  const pair = await makeFilmPair(cache);
  for (const film of films) {
    const folder = resolve(root, 'video', film.name);
    await mkdir(folder, { recursive: true });
    await symlink(film.source, resolve(folder, 'course-film'));
    for (const voice of COURSE_FILM_VOICES) {
      const asset = film.editions[voice].video;
      // A film with separate voices is really cut by ffmpeg, so it needs real media.
      const bytes = film.delivery
        ? await readFile(pair[voice])
        : Buffer.from(`synthetic ${asset.file}`);
      await writeFile(resolve(cache, asset.file), bytes);
      film.editions[voice].video = { ...asset, size: bytes.length, sha256: sha256(bytes) };
    }
    await writeFile(resolve(folder, 'course-film.json'), JSON.stringify(film));
  }
  await addCourseFilmEditions(site, root);
  return resolve(site, COURSE_FILM_MEDIA, filmVideo(films[0]!, 'ru'));
}

export function localizedLandingFixture(
  base: string,
  video: string,
  captions: string,
  chapters: string,
  lang: 'en' | 'he' | 'ru',
): string {
  const tracks = CAPTION_LANGUAGES.map(
    (code) =>
      `<track kind="subtitles" srclang="${code}" src="${base}${captions}"${code === lang ? ' default' : ''}>`,
  ).join('');
  const chapter =
    lang === 'he'
      ? `<track kind="chapters" srclang="he" label="פרקים" src="${base}${chapters}">`
      : `<track kind="chapters" src="${base}${chapters}">`;
  return `<html><body><figure class="hero-media"><video><source src="${base}${video}">${tracks}${chapter}</video></figure></body></html>`;
}

export async function checkSharedFixtureFiles(
  site: string,
  names: Iterable<string>,
): Promise<void> {
  for (const name of names) {
    assert.ok(await readFile(resolve(site, COURSE_FILM_MEDIA, name)));
    await assert.rejects(readFile(resolve(site, 'en', COURSE_FILM_MEDIA, name)), {
      code: 'ENOENT',
    });
  }
}

export async function checkRussianDefaultMismatch(
  site: string,
  run: () => { status: number | null; stderr: string },
): Promise<void> {
  const page = resolve(site, 'ru/index.html');
  const original = await readFile(page, 'utf8');
  const changed = original.replace(/(<source src="[^"]+landing-route\.)ru(\.mp4")/u, '$1en$2');
  assert.notEqual(changed, original);
  await writeFile(page, changed);
  const rejected = run();
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /landing-route\.ru\.mp4/u);
  await writeFile(page, original);
}
