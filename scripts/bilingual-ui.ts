import { posix } from 'node:path';

import {
  PRIMARY_LOCALE,
  PUBLIC_BASE_PATH,
  SITE_ORIGIN,
  SUPPORTED_LOCALES,
  type SiteLocale,
} from './bilingual-locales.ts';
const languageSwitch = (
  path: string,
  locale: SiteLocale,
  relativeHome: string,
  choices: readonly (typeof SUPPORTED_LOCALES)[number][] = SUPPORTED_LOCALES,
): string => {
  const label = SUPPORTED_LOCALES.find((item) => item.code === locale)!.label;
  const links = choices
    .map(({ code, nativeLabel }) => {
      const destination = relativeHome.startsWith('/')
        ? path === 'index.html'
          ? `${code}/`
          : `${code}/${path}`
        : posix.relative(
            posix.dirname(`${locale}/${path}`),
            path === 'index.html' ? `${code}/` : `${code}/${path}`,
          ) || './';
      const current = code === locale ? ' aria-current="page"' : '';
      const href = relativeHome.startsWith('/') ? `${relativeHome}${destination}` : destination;
      const routeHref = path === 'index.html' && !href.endsWith('/') ? `${href}/` : href;
      return `<a href="${routeHref}" lang="${code}"${current}>${nativeLabel}</a>`;
    })
    .join('');
  return `<details class="language-switch"><summary>${label}</summary><div role="group" aria-label="${label}">${links}</div></details>`;
};

export const addLanguageSwitch = (
  html: string,
  path: string,
  locale: SiteLocale,
  relativeHome: string,
  withTranslation = false,
  assetHome = relativeHome,
  choices: readonly (typeof SUPPORTED_LOCALES)[number][] = SUPPORTED_LOCALES,
): string => {
  const markup = languageSwitch(path, locale, relativeHome, choices);
  const language = SUPPORTED_LOCALES.find((item) => item.code === locale)!;
  const declared = /<html\b([^>]*)>/iu;
  const withLanguage = html.replace(declared, (_tag, attributes: string) => {
    const attrs = attributes
      .replace(/\s+lang=(?:"[^"]*"|'[^']*')/iu, '')
      .replace(/\s+dir=(?:"[^"]*"|'[^']*')/iu, '');
    return `<html${attrs} lang="${locale}" dir="${language.dir}">`;
  });
  const withSwitch = /class="[^"]*site-topbar/iu.test(withLanguage)
    ? /class="[^"]*deck-topbar/iu.test(withLanguage)
      ? withLanguage.replace(
          /(<div\b[^>]*class="[^"]*site-page-actions[^"]*"[^>]*>)/iu,
          `$1${markup}`,
        )
      : withLanguage.replace(
          /(<div\b[^>]*class="[^"]*site-topbar__identity[^"]*"[^>]*>[\s\S]*?)(<\/div>)/iu,
          `$1${markup}$2`,
        )
    : withLanguage.replace(/(<header\b[^>]*>)/iu, `$1${markup}`);
  const runtimeTags =
    locale === PRIMARY_LOCALE && withTranslation
      ? `<script src="${assetHome}course-translations/${path.replace(/\.html$/u, '').replaceAll('/', '-')}.js"></script><script src="${assetHome}runtime-translator.js"></script>`
      : '';
  const navigationTags = `<link rel="stylesheet" href="${assetHome}language-switch.css">${runtimeTags}<script defer src="${assetHome}language-switch.js"></script>`;
  const switched = withSwitch.replace(/<head\b[^>]*>/iu, (head) => `${head}${navigationTags}`);
  return addLanguageMetadata(switched, path, locale, choices);
};

export const addLanguageMetadata = (
  html: string,
  path: string,
  locale: SiteLocale,
  availableLocales: readonly (typeof SUPPORTED_LOCALES)[number][],
): string => {
  const urlForLocale = (code: SiteLocale): string => {
    const route = path === 'index.html' ? `${code}/` : `${code}/${path}`;
    return `${SITE_ORIGIN}${PUBLIC_BASE_PATH}${code === PRIMARY_LOCALE && path === 'index.html' ? '' : route}`;
  };
  const primaryUrl = urlForLocale(PRIMARY_LOCALE);
  const canonicalUrl = urlForLocale(locale);
  const alternatives = availableLocales
    .map(({ code }) => `<link rel="alternate" hreflang="${code}" href="${urlForLocale(code)}">`)
    .join('');
  const metadata = `<link rel="canonical" href="${canonicalUrl}">${alternatives}<link rel="alternate" hreflang="x-default" href="${primaryUrl}">`;
  const withAlternates = html.replace('</head>', `${metadata}\n</head>`);
  const openGraphLocale = SUPPORTED_LOCALES.find((item) => item.code === locale)!.ogLocale;
  const ogValues = [
    ['og:url', canonicalUrl],
    ['og:locale', openGraphLocale],
  ];
  const withOpenGraph = ogValues
    .reduce((current, [property, content]) => {
      const tag = new RegExp(`<meta[^>]*property=["']${property}["'][^>]*>`, 'giu');
      return current
        .replace(tag, '')
        .replace('</head>', `<meta property="${property}" content="${content}">\n</head>`);
    }, withAlternates)
    .replace(/<meta[^>]*property=["']og:locale:alternate["'][^>]*>/giu, '');
  const alternateLocales = availableLocales
    .filter((item) => item.code !== locale)
    .map((item) => `<meta property="og:locale:alternate" content="${item.ogLocale}">`)
    .join('');
  const withAlternatesOpenGraph = withOpenGraph.replace('</head>', `${alternateLocales}\n</head>`);
  return path === 'index.html' && locale === PRIMARY_LOCALE
    ? withAlternatesOpenGraph.replace(
        /(property="og:image"\s+content=")[^"]+/u,
        `$1${SITE_ORIGIN}${PUBLIC_BASE_PATH}og-cover-en.png`,
      )
    : withAlternatesOpenGraph;
};
