import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

import {
  filmHlsNames,
  filmPreview,
  filmVideo,
  readCourseFilms,
  type CourseFilm,
} from './course-film-catalog.ts';
import { checkPackagedFilm, packageFilm, peakBitRate } from './course-film-hls.ts';
import { makeFilmPair } from './course-film-pages-test-support.ts';

const run = promisify(execFile);

await test('one picture and two voices are cut from an MP4 pair without changing the streams', async (t) => {
  const root = await mkdtemp(resolve(tmpdir(), 'film-hls-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [first] = await readCourseFilms(process.cwd());
  const film: CourseFilm = { ...first!, delivery: 'hls' };
  const sources = await makeFilmPair(root);
  const media = resolve(root, 'media');
  await mkdir(resolve(media, 'course-films', film.name), { recursive: true });
  await packageFilm(film, sources, media);
  await checkPackagedFilm(film, sources, media);

  assert.match(filmVideo(film, 'ru'), /\.ru\.m3u8$/u);
  assert.match(filmPreview(film, 'ru'), /-preview\.mp4$/u);
  const master = await readFile(resolve(media, filmVideo(film, 'en')), 'utf8');
  assert.match(master, /CODECS="avc1\.6400[0-9a-f]{2},mp4a\.40\.2",RESOLUTION=320x180,/u);
  assert.match(master, /LANGUAGE="en".*-voice-en\.m3u8"/u);
  // Without it WebKit adds an empty caption track of its own and turns the subtitles off on play.
  assert.match(master, /,CLOSED-CAPTIONS=NONE$/mu);

  await t.test('a voice that is not the accepted one is refused', async () => {
    await assert.rejects(
      checkPackagedFilm(film, { en: sources.ru, ru: sources.en }, media),
      /stream differs/u,
    );
  });
  await t.test('a playlist that does not cover its file is refused', async () => {
    const picture = resolve(media, 'course-films', film.name, `${filmHlsNames(film).picture}.mp4`);
    await writeFile(picture, Buffer.concat([await readFile(picture), Buffer.alloc(8)]));
    await assert.rejects(checkPackagedFilm(film, sources, media), /do not cover/u);
  });
  await t.test('different pictures cannot share one picture track', async () => {
    const other = resolve(root, 'other.mp4');
    await run('ffmpeg', ['-v', 'error', '-i', sources.en, '-vf', 'negate', '-c:a', 'copy', other]);
    await assert.rejects(
      packageFilm(film, { ru: sources.ru, en: other }, media),
      /pictures differ/u,
    );
  });
});

await test('the peak bit rate comes from the largest segment', () => {
  const playlist = [
    '#EXTINF:2.0,',
    '#EXT-X-BYTERANGE:1000@0',
    'a.mp4',
    '#EXTINF:1.0,',
    '#EXT-X-BYTERANGE:900@1000',
    'a.mp4',
  ].join('\n');
  assert.equal(peakBitRate(playlist), 7200);
  assert.throws(() => peakBitRate('#EXTM3U'), /no segments/u);
});
