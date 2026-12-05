import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { readChapters } from '../docs/pages/sdlc-development/guides/assets/video/chapters.ts';
import type { CourseFilm, CourseFilmLocale } from './course-film-catalog.ts';

export async function courseFilmChapters(
  root: string,
  film: CourseFilm,
  locale: CourseFilmLocale,
): Promise<unknown> {
  assert.ok(film.guide);
  if (!film.chapters) return undefined;
  const edition = film.chapters[locale === 'ru' ? 'en' : locale];
  const times = await readFile(resolve(film.source, edition.file), 'utf8');
  if (locale !== 'ru') return JSON.parse(times);

  const russian = readChapters(await readFile(resolve(root, film.guide.chapters), 'utf8'));
  const timing = readChapters(times);
  assert.ok(russian && timing, `${film.name}: invalid chapter data`);
  assert.equal(russian.length, timing.length, `${film.name}: chapter counts differ`);
  assert.equal(
    new Set(russian.map((chapter) => chapter.n)).size,
    russian.length,
    `${film.name}: duplicate RU chapter number`,
  );
  const byNumber = new Map(timing.map((chapter) => [chapter.n, chapter]));
  assert.equal(byNumber.size, timing.length, `${film.name}: duplicate chapter timing number`);
  return russian.map(({ n, title, step, pageStep }) => {
    const retimed = byNumber.get(n);
    assert.ok(retimed, `${film.name}: missing timing for chapter ${n}`);
    const { start, speechStart, end } = retimed;
    return {
      n,
      title,
      step,
      ...(pageStep === undefined ? {} : { pageStep }),
      start,
      speechStart,
      end,
    };
  });
}
