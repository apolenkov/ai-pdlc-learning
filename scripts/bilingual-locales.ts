export const SUPPORTED_LOCALES = [
  {
    code: 'en',
    label: 'Language',
    nativeLabel: 'English',
    dir: 'ltr',
    ogLocale: 'en_US',
    videoLocale: 'en',
  },
  {
    code: 'ru',
    label: 'Язык',
    nativeLabel: 'Русский',
    dir: 'ltr',
    ogLocale: 'ru_RU',
    videoLocale: 'ru',
  },
] as const;

export type SiteLocale = (typeof SUPPORTED_LOCALES)[number]['code'];
export type VideoLocale = 'en' | 'ru';
export const VIDEO_LOCALES: VideoLocale[] = SUPPORTED_LOCALES.flatMap((locale) =>
  'videoLocale' in locale && locale.videoLocale ? [locale.videoLocale] : [],
);

export const PUBLIC_BASE_PATH = '/ai-pdlc-learning/';
export const SITE_ORIGIN = 'https://apolenkov.github.io';
export const SOURCE_LOCALE = 'ru' satisfies SiteLocale;
export const PRIMARY_LOCALE = 'en' satisfies SiteLocale;
