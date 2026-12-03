import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

import { translateHtml } from '../html.ts';
import type { SiteEntry } from '../../bilingual-routes.ts';
import { SUPPORTED_LOCALES } from '../../bilingual-locales.ts';
import { addLanguageSwitch } from '../../bilingual-ui.ts';
import { hasHebrewPage, hebrewDictionary } from './catalogs.ts';
import { hebrewIntentTemplateEntries } from './intent-templates.ts';

export const hebrewRuntimePath = 'he/hebrew-runtime.js';
export const hebrewStylePath = 'he/hebrew.css';

const hebrewPageEntries = (
  source: string,
  path: string,
  root: string,
  chrome: (content: string) => string,
): SiteEntry[] => {
  const dictionary = hebrewDictionary(path, root);
  const home = '../'.repeat(path.split('/').length - 1);
  const dataPath = 'course-translations/' + path.replace(/\.html$/u, '.js');
  const payload = JSON.stringify(dictionary).replaceAll('<', '\\u003c');
  const tags = `<link rel="stylesheet" href="${home}hebrew.css"><script defer src="${home}${dataPath}"></script><script defer src="${home}hebrew-runtime.js"></script>`;
  const page = chrome(translateHtml(source, 'he', dictionary)).replace(
    '</head>',
    (end) => tags + end,
  );
  return [
    { path: 'he/' + path, content: page },
    { path: 'he/' + dataPath, content: `window.courseHebrewDictionary=Object.freeze(${payload});` },
  ];
};

const hebrewSharedAssets = async (root: string): Promise<SiteEntry[]> => {
  const base = resolve(root, 'scripts/i18n/hebrew');
  const bundle = await build({
    entryPoints: [resolve(base, 'runtime.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  return [
    { path: hebrewRuntimePath, content: bundle.outputFiles[0]!.text },
    { path: hebrewStylePath, content: await readFile(resolve(base, 'hebrew.css'), 'utf8') },
  ];
};

/** Replace only Hebrew fallback routes for which the course has a checked-in catalog. */
export const addHebrewRoutes = async (
  bilingualEntries: SiteEntry[],
  originals: readonly SiteEntry[],
  root: string,
  placeHtml: (html: string, relativeHome: string) => string,
): Promise<SiteEntry[]> => {
  const { sourcePages, downloads } = await hebrewIntentTemplateEntries(root, placeHtml);
  const templates = new Map(sourcePages.map(({ path, content }) => [path, content]));
  const byPath = new Map([...bilingualEntries, ...downloads].map((entry) => [entry.path, entry]));
  for (const entry of originals) {
    const path = entry.path;
    if (!path.endsWith('.html') || !hasHebrewPage(path, root)) continue;
    const en = byPath.get('en/' + path);
    const englishAvailable =
      en && 'content' in en && !/<meta\s+http-equiv="refresh"/iu.test(en.content);
    const choices = SUPPORTED_LOCALES.filter(({ code }) => code !== 'en' || englishAvailable);
    const home = '../'.repeat(path.split('/').length - 1);
    const source =
      templates.get(path) ??
      ('content' in entry ? entry.content : await readFile(entry.from, 'utf8'));
    const pageEntries = hebrewPageEntries(source, path, root, (page) =>
      addLanguageSwitch(page, path, 'he', home, false, home, choices),
    );
    for (const localized of pageEntries) byPath.set(localized.path, localized);
  }
  return [...byPath.values(), ...(await hebrewSharedAssets(root))];
};
