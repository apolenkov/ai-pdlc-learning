import { cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { copies, termsFilms } from '../../video/_shared/sync.mjs';

export type FilmGenerator = 'build-captions' | 'make-vtt' | 'build';

export const hasTerms = (name: string): boolean => termsFilms()[name] !== undefined;

/** Генератор дорожки ролика: свой файл в Git или общий make-vtt из video/_shared. */
export const generatorOf = (name: string, tracked: Set<string>): FilmGenerator | undefined => {
  const film = `video/${name}/film`;
  if (tracked.has(`${film}/tools/build-captions.mjs`)) return 'build-captions';
  if (tracked.has(`${film}/tools/make-vtt.mjs`)) return 'make-vtt';
  if (tracked.has(`${film}/tools/build.mjs`)) return 'build';
  // make-vtt.mjs живёт один раз в video/_shared; ролик с дорожкой и словарём собирает её оттуда.
  if (termsFilms()[name] !== undefined) return 'make-vtt';
  return undefined;
};

/** Материализует общие файлы ролика в его копию так же, как `npm run video:prepare`. */
export const materializeShared = async (name: string, film: string): Promise<void> => {
  for (const copy of copies().filter((item) => item.film === name)) {
    const target = join(film, copy.rel);
    await mkdir(dirname(target), { recursive: true });
    await cp(copy.source, target);
  }
};
