/** Link-preview (Open Graph) tags of the public landing, taken from the page itself: its title and lede. */
export const SITE_URL = 'https://apolenkov.github.io/ai-pdlc-learning/';
export const OG_IMAGE = 'og-cover.png';
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 627;

const escapeAttribute = (value: string): string =>
  value.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;');

const textOf = (html: string, pattern: RegExp, what: string): string => {
  const match = pattern.exec(html);
  const text = match?.[1]
    ?.replace(/<[^>]*>/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  if (!text) throw new Error(`Landing has no ${what} for the link preview`);
  return text;
};

/** Adds og:* and twitter:card tags before `</head>`; the absolute https URLs are what link-preview crawlers need. */
export const addSocialPreview = (html: string): string => {
  const title = textOf(html, /<title>([^<]*)<\/title>/u, 'title');
  const description = textOf(html, /<p class="catalog-lede">([\s\S]*?)<\/p>/u, 'lede');
  const tags = [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', 'AI PDLC Learning'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', SITE_URL],
    ['property', 'og:image', `${SITE_URL}${OG_IMAGE}`],
    ['property', 'og:image:type', 'image/png'],
    ['property', 'og:image:width', String(OG_IMAGE_WIDTH)],
    ['property', 'og:image:height', String(OG_IMAGE_HEIGHT)],
    ['property', 'og:image:alt', title],
    ['name', 'twitter:card', 'summary_large_image'],
  ]
    .map(
      ([key, name, content]) => `  <meta ${key}="${name}" content="${escapeAttribute(content!)}">`,
    )
    .join('\n');
  if (!html.includes('</head>')) throw new Error('Landing has no </head>');
  return html.replace('</head>', () => `${tags}\n</head>`);
};
