import assert from 'node:assert/strict';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import { addGuideVideo, GUIDE_VIDEOS, pagesWithVideo } from '../../guide-video.ts';
import { addLandingVideo, LANDING_VIDEO, readLandingVideoManifest } from '../../landing-video.ts';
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

  if (!(await addLandingVideo(output, root, 'ru', site))) return;
  const film = await readLandingVideoManifest(root);
  const trackRoot = dirname(resolve(root, LANDING_VIDEO.manifest));
  const media = resolve(site, LANDING_VIDEO.outputDir);
  const homepage = resolve(output, LANDING_VIDEO.page);
  let html = await readFile(homepage, 'utf8');
  for (const track of [film.tracks.captions, film.tracks.chapters]) {
    const translated = hebrewTrack(track.file);
    await copyFile(resolve(trackRoot, translated), resolve(media, basename(translated)));
    const label = track.kind === 'captions' ? 'כתוביות בעברית' : 'פרקים';
    const withTrack = html.replace(/<track\b[^>]*>/giu, (tag) => {
      if (!tag.includes(`kind="${track.kind}"`) || !tag.includes('/' + track.file + '"'))
        return tag;
      return tag
        .replace('srclang="ru"', 'srclang="he"')
        .replace(/label="[^"]*"/u, `label="${label}"`)
        .replace('/' + track.file + '"', '/' + translated + '"');
    });
    assert.notEqual(withTrack, html, 'Missing landing track: ' + track.file);
    html = withTrack;
  }
  const labelPattern = /Видео: один маршрут по главной странице, (\d+) мин (\d+) с/gu;
  const sourceCaption = 'Обзор главной: карта PDLC, курсы и справка';
  assert.match(html, labelPattern, 'Missing landing video label');
  assert.ok(html.includes(sourceCaption), 'Missing landing video caption');
  html = html
    .replace(labelPattern, 'סיור בדף הבית של הקורס, $1 דקות ו־$2 שניות')
    .replaceAll(sourceCaption, 'סיור בדף הבית: מפת PDLC, הקורסים וחומרי העזר');
  await writeFile(homepage, html);
};
