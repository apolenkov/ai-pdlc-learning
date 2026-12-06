import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { dirname, posix } from 'node:path';
import { build } from 'esbuild';

import { examplePagePath } from './example-pages.ts';
import { siteMarkdownLinks } from './markdown-links.ts';
import { EXAMPLE_MARKDOWN } from './guide-content.ts';
import { LANGUAGE_SWITCH_CSS, languageSwitchScript } from './bilingual-language-switch.ts';
import { addLanguageSwitch } from './bilingual-ui.ts';
export { addLanguageMetadata, addLanguageSwitch } from './bilingual-ui.ts';
export { languageSwitchScript } from './bilingual-language-switch.ts';
import {
  PRIMARY_LOCALE,
  PUBLIC_BASE_PATH,
  SITE_ORIGIN,
  SOURCE_LOCALE,
  SUPPORTED_LOCALES,
  type SiteLocale,
} from './bilingual-locales.ts';
export {
  PRIMARY_LOCALE,
  SOURCE_LOCALE,
  SUPPORTED_LOCALES,
  VIDEO_LOCALES,
  type SiteLocale,
  type VideoLocale,
} from './bilingual-locales.ts';
import { hasHebrewPage } from './i18n/hebrew/catalogs.ts';
import { loadEnglishDictionary, translateHtml } from './i18n/html.ts';

export type SiteEntry = { path: string; content: string } | { path: string; from: string };

const CATALOGS_BY_PAGE: Readonly<Record<string, readonly string[]>> = {
  'index.html': ['landing', 'shared-ui'],
  'guides/index.html': [
    'course-index-01',
    'course-index-02',
    'course-index-03',
    'course-index-04',
    'shared-ui',
  ],
  'guides/p1-zachem.html': ['guide-p1*', 'shared-ui'],
  'roles.html': ['reference-roles', 'shared-ui'],
  'glossary.html': ['reference-glossary*', 'shared-ui'],
  'guides/p4-metarepository.html': ['reference-metarepository*', 'shared-ui'],
  'guides/examples/legacy-calculator/confluence-page.html': ['example-confluence', 'shared-ui'],
  'guides/examples/intent-plan/strong-intent.html': ['example-intent-plan', 'shared-ui'],
  'guides/intent.html': ['intent-overview*', 'shared-ui'],
  'guides/i1-effect.html': ['intent-i1-effect*', 'shared-ui'],
  'guides/i2-bounds.html': ['intent-i2-bounds*', 'shared-ui'],
  'guides/i3-plan.html': ['intent-i3-plan*', 'shared-ui'],
  'guides/i4-accept.html': ['intent-i4-accept*', 'shared-ui'],
  'examples/credit-calculator.html': ['top-calculator', 'shared-ui'],
  'corporate-resources.html': [
    'top-corporate-01',
    'top-corporate-02',
    'top-corporate-03',
    'top-corporate-04',
    'top-corporate-05',
    'top-corporate-06',
    'top-corporate-copy',
    'shared-ui',
  ],
  'analytics-process-sdd.html': ['top-deck-01', 'top-deck-02', 'top-deck-03', 'shared-ui'],
  'harness-levels.html': ['top-harness', 'shared-ui'],
  'intent-maturity-map.html': ['top-maturity-01*', 'shared-ui'],
  'architecture-maturity-map.html': ['top-maturity-02*', 'shared-ui'],
  'implementation-maturity-map.html': ['top-maturity-02*', 'top-maturity-03*', 'shared-ui'],
  'testing-maturity-map.html': ['top-maturity-03*', 'top-maturity-04*', 'shared-ui'],
  'release-maturity-map.html': ['top-maturity-03*', 'top-maturity-04*', 'shared-ui'],
  'observation-maturity-map.html': ['top-maturity-03*', 'top-maturity-04*', 'shared-ui'],
  'guides/p2-git.html': ['foundation-p2-*', 'shared-ui'],
  'guides/p3-sdd.html': ['foundation-sdd-*', 'shared-ui'],
  'guides/s1-git.html': ['foundation-stage1-*', 'shared-ui'],
  'guides/s2-review.html': ['foundation-stage2-*', 'shared-ui'],
  'guides/s3-openspec.html': ['practice-s3-openspec-*', 'shared-ui'],
  'guides/s4-product.html': ['practice-s4-product-*', 'shared-ui'],
  'guides/s4a-new.html': ['practice-s4a-new-*', 'shared-ui'],
  'guides/s4b-legacy.html': ['practice-s4b-legacy-*', 'shared-ui'],
  'guides/s4-team.html': ['practice-s4-team-*', 'shared-ui'],
  'guides/d1-delivery.html': ['practice-d1-delivery-*', 'shared-ui'],
};
const CATALOG_DIRECTORY = 'scripts/i18n/catalogs';
const publicLocalesForPage = (
  path: string,
  root: string,
  authoredEnglish: boolean,
): (typeof SUPPORTED_LOCALES)[number][] =>
  SUPPORTED_LOCALES.filter(
    ({ code }) =>
      code === SOURCE_LOCALE ||
      (code === 'he' && hasHebrewPage(path, root)) ||
      (code === PRIMARY_LOCALE && (authoredEnglish || hasPageTranslation(path, root))),
  );
const catalogsForPage = (path: string, root: string): readonly string[] => {
  const configured =
    CATALOGS_BY_PAGE[path] ??
    (path.startsWith('guides/examples/') ? ['example-pages', 'shared-ui'] : []);
  return configured.flatMap((name) => {
    if (!name.endsWith('*'))
      return existsSync(resolve(root, CATALOG_DIRECTORY, `${name}.json`)) ? [name] : [];
    const prefix = name.slice(0, -1);
    return readdirSync(resolve(root, CATALOG_DIRECTORY))
      .filter((filename) => filename.endsWith('.json') && filename.startsWith(prefix))
      .map((filename) => filename.slice(0, -5));
  });
};
const hasPageTranslation = (path: string, root: string): boolean =>
  catalogsForPage(path, root).some((name) => name !== 'shared-ui');
const translationScriptPath = (path: string): string =>
  `en/course-translations/${path.replace(/\.html$/u, '').replaceAll('/', '-')}.js`;
export const translationScriptFiles = (root: string): string[] =>
  Object.keys(CATALOGS_BY_PAGE)
    .filter((path) => hasPageTranslation(path, root))
    .map(translationScriptPath);
export const translatedPagePaths = (root: string): string[] => [
  ...new Set([
    ...Object.keys(CATALOGS_BY_PAGE).filter((path) => hasPageTranslation(path, root)),
    ...EXAMPLE_MARKDOWN.map((name) => `guides/${examplePagePath(name)}`).filter((path) =>
      existsSync(resolve(root, 'docs/pages/sdlc-development', path.replace(/\.html$/u, '.en.md'))),
    ),
  ]),
];

const isHtml = (path: string): boolean => path.endsWith('.html');

const rewriteRootUrl = (value: string): string => {
  if (/^(?:\/\/|#)/u.test(value)) return value;
  const originalValue = value;
  const isAbsoluteUrl = /^[a-z][a-z\d+.-]*:/iu.test(value);
  let absoluteOrigin = '';
  if (isAbsoluteUrl) {
    try {
      const absolute = new URL(value);
      if (absolute.origin !== SITE_ORIGIN) return value;
      absoluteOrigin = absolute.origin;
      value = `${absolute.pathname}${absolute.search}${absolute.hash}`;
    } catch {
      return value;
    }
  }
  const separator = value.search(/[?#]/u);
  const rawPath = separator < 0 ? value : value.slice(0, separator);
  const suffix = separator < 0 ? '' : value.slice(separator);
  const projectBase = PUBLIC_BASE_PATH.replace(/\/$/u, '');
  const isProjectPath = rawPath === projectBase || rawPath.startsWith(`${projectBase}/`);
  if (absoluteOrigin && !isProjectPath) return originalValue;
  const path = isProjectPath
    ? rawPath.slice(projectBase.length).replace(/^\/+/, '')
    : rawPath.replace(/^\//u, '').replace(/^\.\//u, '');
  if (path.startsWith('../')) return value;
  if (path.startsWith(`${PRIMARY_LOCALE}/`))
    return `${absoluteOrigin}${PUBLIC_BASE_PATH}${path}${suffix}`;
  const sourceLocalePrefix = `${SOURCE_LOCALE}/`;
  const englishPath = path.startsWith(sourceLocalePrefix)
    ? path.slice(sourceLocalePrefix.length)
    : path;
  if (!path) {
    const isRoot = ['', '/', './', PUBLIC_BASE_PATH, projectBase].includes(rawPath);
    return isRoot ? `${absoluteOrigin}${PUBLIC_BASE_PATH}${suffix}` : value;
  }
  return `${absoluteOrigin}${PUBLIC_BASE_PATH}${PRIMARY_LOCALE}/${englishPath}${suffix}`;
};

const rewriteSrcset = (value: string): string =>
  value.trimStart().startsWith('data:')
    ? value
    : value.replace(
        /(^|,)\s*([^\s,]+)([^,]*)/gu,
        (_match, separator: string, url: string, rest: string) =>
          `${separator}${separator && rest ? ' ' : ''}${rewriteRootUrl(url)}${rest}`,
      );

const rewriteTagUrls = (tag: string): string =>
  tag.replace(
    /(\s)(href|src|poster|srcset|imagesrcset)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/giu,
    (
      _match,
      space: string,
      attribute: string,
      equals: string,
      double?: string,
      single?: string,
      bare?: string,
    ) => {
      const value = double ?? single ?? bare ?? '';
      const quote = double !== undefined ? '"' : single !== undefined ? "'" : '';
      const rewrittenValue = /^(?:srcset|imagesrcset)$/iu.test(attribute)
        ? rewriteSrcset(value)
        : rewriteRootUrl(value);
      return `${space}${attribute}${equals}${quote}${rewrittenValue}${quote}`;
    },
  );

const rootEnglishLinks = (html: string): string =>
  html.replace(
    /<!--[\s\S]*?-->|<(script|style|pre|code|textarea)\b(?:[^>"']+|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<[a-z][a-z\d:-]*(?:[^>"']+|"[^"]*"|'[^']*')*>/giu,
    (part) => {
      if (part.startsWith('<!--')) return part;
      if (/^<(?:script|style|pre|code|textarea)\b/iu.test(part)) {
        const openTag = /^<[a-z][a-z\d:-]*(?:[^>"']+|"[^"]*"|'[^']*')*>/iu.exec(part)?.[0];
        return openTag ? `${rewriteTagUrls(openTag)}${part.slice(openTag.length)}` : part;
      }
      return rewriteTagUrls(part);
    },
  );

const legacyRedirect = (
  target: string,
  outputPath: string,
  locale: SiteLocale = SOURCE_LOCALE,
): string => {
  const [rawPath = '', fragment] = target.split('#', 2);
  const normalized = posix.normalize(rawPath.replace(/^\//u, '')).replace(/\/$/u, '');
  const isDirectory =
    rawPath.endsWith('/') || SUPPORTED_LOCALES.some(({ code }) => code === normalized);
  const suffix = (isDirectory ? '/' : '') + (fragment ? `#${fragment}` : '');
  const relativePath = posix.relative(posix.dirname(outputPath), normalized) || '.';
  const redirect = relativePath + suffix;
  const canonical = `${SITE_ORIGIN}${PUBLIC_BASE_PATH}${normalized}${suffix}`;
  const { dir, redirectTitle, redirectLabel, redirectHomeLabel } = SUPPORTED_LOCALES.find(
    ({ code }) => code === locale,
  )!;
  return `<!doctype html>\n<html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${redirect}"><link rel="canonical" href="${canonical}"><title>${redirectTitle} · AI PDLC Learning</title><script>const target=new URL(${JSON.stringify(redirect)},location.href);target.search=location.search;if(location.hash)target.hash=location.hash;location.replace(target.href);</script></head><body><p><a href="${redirect}">${normalized === locale ? redirectHomeLabel : redirectLabel}</a></p></body></html>\n`;
};

const relativeHomeFor = (path: string): string => '../'.repeat(path.split('/').length - 1);

const readHtmlEntry = (entry: SiteEntry): Promise<string> =>
  'content' in entry ? Promise.resolve(entry.content) : readFile(entry.from, 'utf8');

const authoredEnglishFor = async (
  entry: SiteEntry,
  path: string,
  englishSources: ReadonlyMap<string, string>,
): Promise<string | undefined> => {
  const authored = englishSources.get(path);
  if (authored) return authored;
  if (!('from' in entry)) return undefined;
  const alternate = entry.from.replace(/\.html$/u, '.en.html');
  return existsSync(alternate) ? readFile(alternate, 'utf8') : undefined;
};

const localizedContentPage = async (
  entry: SiteEntry,
  root: string,
  englishSources: ReadonlyMap<string, string>,
): Promise<{ localized: SiteEntry[]; legacy: SiteEntry }> => {
  const { path } = entry;
  const source = await readHtmlEntry(entry);
  const catalogs = catalogsForPage(path, root);
  const hasCatalog = catalogs.some((name) => name !== 'shared-ui');
  const dictionary = loadEnglishDictionary(catalogs);
  const authoredEnglish = await authoredEnglishFor(entry, path, englishSources);
  const translated = hasCatalog || authoredEnglish !== undefined;
  const relativeHome = relativeHomeFor(path);
  const publicLocales = publicLocalesForPage(path, root, authoredEnglish !== undefined);
  const russian =
    publicLocales.length > 1
      ? addLanguageSwitch(
          source,
          path,
          SOURCE_LOCALE,
          relativeHome,
          false,
          relativeHome,
          publicLocales,
        )
      : source;
  const localized: SiteEntry[] = [{ path: `ru/${path}`, content: russian }];

  if (translated) {
    const englishSource = authoredEnglish ?? translateHtml(source, 'en', dictionary);
    const english = addLanguageSwitch(
      translateHtml(
        englishSource,
        'en',
        authoredEnglish ? loadEnglishDictionary(['shared-ui']) : dictionary,
      ),
      path,
      PRIMARY_LOCALE,
      relativeHome,
      hasCatalog,
      relativeHome,
      publicLocales,
    );
    localized.push({ path: `en/${path}`, content: english });
    if (hasCatalog)
      localized.push({
        path: translationScriptPath(path),
        content: `window.courseEnglishDictionary=Object.freeze(${JSON.stringify(dictionary).replace(/</gu, '\\u003c')});`,
      });
  } else {
    localized.push({ path: `en/${path}`, content: legacyRedirect(`ru/${path}`, `en/${path}`) });
  }

  const rootPage =
    path === 'index.html'
      ? addLanguageSwitch(
          rootEnglishLinks(translateHtml(source, 'en', dictionary)),
          path,
          PRIMARY_LOCALE,
          PUBLIC_BASE_PATH,
          hasCatalog,
          `${PUBLIC_BASE_PATH}en/`,
          publicLocales,
        )
      : legacyRedirect(`ru/${path}`, path);
  return { localized, legacy: { path, content: rootPage } };
};

const localizedRedirectPage = (
  entry: SiteEntry,
  source: string,
  root: string,
  englishSources: ReadonlyMap<string, string>,
): { localized: SiteEntry[]; legacy: SiteEntry } => {
  const { path } = entry;
  const redirectTarget = /http-equiv="refresh"\s+content="0;url=([^"]+)"/iu.exec(source)?.[1];
  const targetValue = redirectTarget?.split(/[?#]/u)[0] ?? '';
  const targetIsDirectory =
    /(?:^|\/)(?:\.{1,2})\/?$/u.test(targetValue) || targetValue.endsWith('/');
  const targetPath = redirectTarget
    ? posix.normalize(posix.join(dirname(path), targetValue)).replace(/\/+$/u, '')
    : '';
  const targetFragment = redirectTarget?.includes('#')
    ? `#${redirectTarget.split('#').at(-1)}`
    : '';
  const resolved =
    !targetPath || targetPath === '.' || targetPath === '..' || targetPath.startsWith('../')
      ? ''
      : targetPath;
  const lookupPath = targetIsDirectory ? `${resolved ? `${resolved}/` : ''}index.html` : resolved;
  const locale =
    !resolved || hasPageTranslation(lookupPath, root) || englishSources.has(lookupPath)
      ? PRIMARY_LOCALE
      : SOURCE_LOCALE;
  const route = resolved
    ? `${resolved}${targetIsDirectory ? '/' : ''}${targetFragment}`
    : targetFragment;
  const russianTarget = `ru/${route}`;
  const englishTarget = `${locale}/${route}`;
  return {
    legacy: { path, content: legacyRedirect(russianTarget, path) },
    localized: [
      { path: `ru/${path}`, content: legacyRedirect(russianTarget, `ru/${path}`) },
      { path: `he/${path}`, content: legacyRedirect(`he/${route}`, `he/${path}`, 'he') },
      {
        path: `en/${path}`,
        content: legacyRedirect(englishTarget, `en/${path}`, locale),
      },
    ],
  };
};

/** English Markdown is served as `X.md`, so its links to `Y.en.md` name `Y.md` on the site. */
const siteText = (path: string, text: string): string =>
  path.endsWith('.md') ? siteMarkdownLinks(text) : text;

const localizedAssetPage = (
  entry: SiteEntry,
  root: string,
  englishAssets: ReadonlyMap<string, string>,
): SiteEntry[] => {
  const { path } = entry;
  const sourcePath =
    'from' in entry ? entry.from : resolve(root, 'docs/pages/sdlc-development', path);
  const extension = path.slice(path.lastIndexOf('.'));
  const alternate = sourcePath.slice(0, -extension.length) + `.en${extension}`;
  return SUPPORTED_LOCALES.map(({ code }) =>
    code === PRIMARY_LOCALE && englishAssets.has(path)
      ? { path: `${code}/${path}`, content: siteText(path, englishAssets.get(path)!) }
      : code === PRIMARY_LOCALE && existsSync(alternate)
        ? extension === '.md'
          ? { path: `${code}/${path}`, content: siteText(path, readFileSync(alternate, 'utf8')) }
          : { path: `${code}/${path}`, from: alternate }
        : { ...entry, path: `${code}/${path}` },
  );
};

export const addBilingualRoutes = async (
  entries: SiteEntry[],
  root: string,
  englishSources: ReadonlyMap<string, string> = new Map(),
  englishAssets: ReadonlyMap<string, string> = new Map(),
): Promise<SiteEntry[]> => {
  const localized: SiteEntry[] = [];
  const legacy: SiteEntry[] = [];

  for (const entry of entries) {
    const { path } = entry;
    if (path === 'environment-scales.html' || path === 'environment-contours.html') {
      legacy.push({
        path,
        content: legacyRedirect(`${SOURCE_LOCALE}/`, path),
      });
      localized.push(
        {
          path: `en/${path}`,
          content: legacyRedirect(`${PRIMARY_LOCALE}/`, `en/${path}`, PRIMARY_LOCALE),
        },
        { path: `ru/${path}`, content: legacyRedirect(`${SOURCE_LOCALE}/`, `ru/${path}`) },
        { path: `he/${path}`, content: legacyRedirect('he/', `he/${path}`, 'he') },
      );
      continue;
    }
    if (!isHtml(path)) {
      legacy.push(entry);
      localized.push(...localizedAssetPage(entry, root, englishAssets));
      continue;
    }

    const source = await readHtmlEntry(entry);
    const routes = /<meta\s+http-equiv="refresh"/iu.test(source)
      ? localizedRedirectPage(entry, source, root, englishSources)
      : await localizedContentPage(entry, root, englishSources);
    for (const locale of SUPPORTED_LOCALES) {
      const localePath = `${locale.code}/${path}`;
      if (routes.localized.some((item) => item.path === localePath)) continue;
      routes.localized.push({
        path: localePath,
        content: legacyRedirect(`${SOURCE_LOCALE}/${path}`, localePath),
      });
    }
    localized.push(...routes.localized);
    legacy.push(routes.legacy);
  }

  const runtimeBuild = await build({
    entryPoints: [resolve(root, 'scripts/i18n/runtime-entry.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  const sharedAssets: SiteEntry[] = [
    { path: 'language-switch.css', content: LANGUAGE_SWITCH_CSS },
    { path: 'language-switch.js', content: languageSwitchScript },
    { path: 'runtime-translator.js', content: runtimeBuild.outputFiles[0]!.text },
  ];
  return [
    ...legacy,
    ...sharedAssets,
    ...localized,
    ...SUPPORTED_LOCALES.flatMap(({ code }) =>
      sharedAssets.map((entry) => ({ ...entry, path: `${code}/${entry.path}` })),
    ),
  ];
};

export const bilingualStaticFiles = (paths: readonly string[]): string[] => [
  ...SUPPORTED_LOCALES.flatMap(({ code }) => paths.map((path) => `${code}/${path}`)),
];
