import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { addGuideVideo, GUIDE_VIDEOS, pagesWithVideo } from '../../guide-video.ts';
import { addLandingVideo } from '../../landing-video.ts';
import { translateHtml } from '../html.ts';
import { findTranslation } from '../core.ts';
import { hebrewDictionary } from './catalogs.ts';

const translatePlayer = async (file: string, dictionary: Readonly<Record<string, string>>) => {
  const content = await readFile(file, 'utf8');
  const localized = content.replace(
    /<template id="guide-video-(?:overlay|credit)[^"]*">[\s\S]*?<\/template>/gu,
    (template) => translateHtml(template, 'he', dictionary),
  );
  await writeFile(file, localized);
};

const hebrewTrack = (path: string): string => path.replace(/(\.[^.]+)$/u, '.he$1');

/** Use the verified original video with the Hebrew captions and chapter timings. */
export const addHebrewMedia = async (site: string, root: string): Promise<void> => {
  if (!pagesWithVideo()) return;
  const output = resolve(site, 'he');
  for (const film of GUIDE_VIDEOS) {
    const dictionary = hebrewDictionary(film.page, root);
    const label = (value: string) => findTranslation(value, dictionary) ?? value;
    const spec = {
      ...film,
      vtt: hebrewTrack(film.vtt),
      chapters: hebrewTrack(film.chapters),
      aria: label(film.aria),
      ...(film.playerTitle ? { playerTitle: label(film.playerTitle) } : {}),
      ...(film.extra ? { extra: { ...film.extra, goal: label(film.extra.goal) } } : {}),
    };
    if (await addGuideVideo(output, root, spec, 'ru', site)) {
      await translatePlayer(resolve(output, film.page), dictionary);
    }
  }

  await addLandingVideo(output, root, 'he', site);
};
