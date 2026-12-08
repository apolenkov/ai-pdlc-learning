import { resolve } from 'node:path';

import { PRIMARY_LOCALE, SOURCE_LOCALE, VIDEO_LOCALES } from './bilingual-locales.ts';
import { addCourseFilmEditions } from './course-film-pages.ts';
import { addGuideVideos, pagesWithVideo } from './guide-video.ts';
import { addHebrewMedia } from './i18n/hebrew/videos.ts';
import { addLandingVideo, LANDING_VIDEO } from './landing-video.ts';
import { dropReplacedFilms } from './replaced-films.ts';
import { courseNavigationRow } from './site-navigation-contract.ts';

export async function buildLearningMedia(outputDir: string, root: string): Promise<void> {
  if (courseNavigationRow() === 'public') {
    for (const locale of VIDEO_LOCALES) {
      const localeOutput = resolve(outputDir, locale);
      const embedded = await addGuideVideos(localeOutput, undefined, root, locale, outputDir);
      process.stdout.write(`Lesson videos ${locale}: ${embedded.size} added\n`);
    }
    process.stdout.write(
      `Landing video EN root: ${(await addLandingVideo(outputDir, root, PRIMARY_LOCALE, outputDir)) ? `added to ${LANDING_VIDEO.page}` : 'block hidden'}\n`,
    );
    for (const locale of VIDEO_LOCALES) {
      const localeOutput = resolve(outputDir, locale);
      const added = await addLandingVideo(localeOutput, root, locale, outputDir);
      process.stdout.write(`Landing video ${locale}: ${added ? 'added' : 'block hidden'}\n`);
    }
    await addHebrewMedia(outputDir, root);
    if (pagesWithVideo()) {
      await addCourseFilmEditions(outputDir, root);
      await dropReplacedFilms(outputDir, root);
    }
  } else {
    const embedded = await addGuideVideos(outputDir, undefined, root, SOURCE_LOCALE);
    process.stdout.write(`Lesson videos ru: ${embedded.size} added\n`);
    process.stdout.write(
      `Landing video: ${(await addLandingVideo(outputDir, root, SOURCE_LOCALE)) ? `added to ${LANDING_VIDEO.page}` : 'block hidden'}\n`,
    );
  }
}
