import { hasHebrewPage } from './i18n/hebrew/catalogs.ts';
import { LEARNING_ENHANCEMENT_PARTS } from './learning-enhancements-css.ts';
import { examplePagePath } from './example-pages.ts';
import {
  EXAMPLE_MARKDOWN,
  GUIDE_SCRIPTS,
  PUBLIC_GUIDE_BINARY_ASSETS,
  PUBLIC_GUIDE_DOCUMENT_ASSETS,
} from './guide-content.ts';
import { pageOutputPaths, pageRedirects } from './pages-route-manifest.ts';
import {
  bilingualStaticFiles,
  SUPPORTED_LOCALES,
  translationScriptFiles,
} from './bilingual-routes.ts';
import { resolve } from 'node:path';

/** Static files the build copies next to the pages; the guide assets are added by the lists in `SITE_FILE_LIST`. */
const runtimeAssets = [
  'atmosphere-contours.svg',
  'atmosphere.css',
  'course-motion.css',
  'course-motion.js',
  'examples/credit-calculator.js',
  'favicon.ico',
  'favicon.svg',
  'og-cover.png',
  'og-cover-en.png',
  'language-switch.css',
  'language-switch.js',
  'runtime-translator.js',
  'corporate-resources.css',
  'harness-levels.css',
  'stage-maturity.css',
  'harness-levels-bpmn.png',
  'guides/guide.css',
  'guides/metarepository.css',
  'guides/course-home.css',
  'guides/learning-enhancements.css',
  'help-reference.css',
  'landing.css',
  'landing.js',
  'analytics-deck-base.css',
  'analytics-deck-stages.css',
  'analytics-deck-layout.css',
  'analytics-deck-process.css',
  'analytics-deck-responsive.css',
  'analytics-deck-viewport.css',
  'analytics-process-sdd.css',
  ...LEARNING_ENHANCEMENT_PARTS.map((part) => `guides/learning-enhancements/${part}`),
  'site-nav-frame.css',
  'site-nav.css',
] as const;

/** Every file of the built site except the stubs of the retired pages: the build test compares the output with it. */
const rootSiteFiles = [
  ...pageOutputPaths,
  ...pageRedirects.map(({ outputPath }) => outputPath),
  ...runtimeAssets,
  ...GUIDE_SCRIPTS.map((name) => `guides/${name}.js`),
  ...PUBLIC_GUIDE_BINARY_ASSETS.map((asset) => `guides/${asset}`),
  ...PUBLIC_GUIDE_DOCUMENT_ASSETS.map((asset) => `guides/${asset}`),
  ...EXAMPLE_MARKDOWN.map((asset) => `guides/${examplePagePath(asset)}`),
] as const;

/** Published files include a complete asset mirror for each locale. Retired route stubs are asserted separately. */
export const SITE_FILE_LIST = [
  'he/hebrew-runtime.js',
  'he/hebrew.css',
  ...rootSiteFiles
    .filter(
      (path) => path.endsWith('.html') && hasHebrewPage(path, resolve(import.meta.dirname, '..')),
    )
    .map((path) => 'he/course-translations/' + path.replace(/\.html$/u, '.js')),
  ...rootSiteFiles,
  ...bilingualStaticFiles(rootSiteFiles),
  ...translationScriptFiles(resolve(import.meta.dirname, '..')),
  ...SUPPORTED_LOCALES.flatMap(({ code }) => [
    `${code}/environment-scales.html`,
    `${code}/environment-contours.html`,
  ]),
] as const;
