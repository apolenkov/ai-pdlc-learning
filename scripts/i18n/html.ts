import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findTranslation, normalizeTranslationText, type TranslationDictionary } from './core.ts';

export type Locale = string;
export type { TranslationDictionary } from './core.ts';
export { normalizeTranslationText, translateTree } from './core.ts';

const CATALOG_DIRECTORY = resolve(dirname(fileURLToPath(import.meta.url)), 'catalogs');
const PROTECTED_ELEMENTS = new Set(['code', 'pre', 'script', 'style', 'textarea']);
const escapeText = (value: string): string =>
  value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');

const escapeAttribute = (value: string, quote: string): string => {
  const escaped = escapeText(value);
  return quote === '"' ? escaped.replace(/"/gu, '&quot;') : escaped.replace(/'/gu, '&#39;');
};

const translateAttribute = (attribute: string, dictionary: TranslationDictionary): string => {
  const match = /^(\s*)([^\s=]+)(\s*=\s*)(["'])([\s\S]*?)\4(\s*)$/u.exec(attribute);
  if (!match) return attribute;
  const [, before = '', name = '', equals = '', quote = '"', value = '', after = ''] = match;
  if (!(
    name === 'alt' ||
    name === 'title' ||
    name === 'content' ||
    name === 'placeholder' ||
    name === 'data-label' ||
    name.startsWith('aria-')
  ))
    return attribute;
  const result = findTranslation(value, dictionary);
  if (result === undefined) return attribute;
  return before + name + equals + quote + escapeAttribute(result, quote) + quote + after;
};

const translateTagAttributes = (tag: string, dictionary: TranslationDictionary): string => {
  const match = /^(<\/?[A-Za-z][^\s/>]*)([\s\S]*?)(\/?>)$/u.exec(tag);
  if (!match) return tag;
  const [, open = '', attributes = '', close = ''] = match;
  const result = attributes.replace(
    /\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gu,
    (attribute) => translateAttribute(attribute, dictionary),
  );
  return open + result + close;
};

/** Translate visible text runs and safe presentation attributes in HTML. */
export const translateHtml = (
  html: string,
  locale: string,
  dictionary: TranslationDictionary,
): string => {
  if (locale === 'ru' || Object.keys(dictionary).length === 0) return html;

  let protectedDepth = 0;
  return html.replace(/<!--[\s\S]*?-->|<![^>]*>|<[^>]*>|[^<]+/gu, (token) => {
    if (token.startsWith('<!--') || token.startsWith('<!')) return token;
    if (!token.startsWith('<')) {
      if (protectedDepth > 0) return token;
      const result = findTranslation(token, dictionary);
      if (result === undefined) return token;
      const leading = /^\s*/u.exec(token)?.[0] ?? '';
      const trailing = /\s*$/u.exec(token)?.[0] ?? '';
      return leading + escapeText(result) + trailing;
    }

    const name = /^<\/?([A-Za-z][\w:-]*)/u.exec(token)?.[1]?.toLowerCase();
    if (!name) return token;
    const closing = /^<\//u.test(token);
    if (closing) {
      if (PROTECTED_ELEMENTS.has(name) && protectedDepth > 0) protectedDepth -= 1;
      return token;
    }
    if (PROTECTED_ELEMENTS.has(name)) {
      protectedDepth += 1;
      return token;
    }
    return protectedDepth > 0 ? token : translateTagAttributes(token, dictionary);
  });
};

/** Load and combine checked-in page dictionaries. */
export const loadEnglishDictionary = (catalogFiles?: readonly string[]): TranslationDictionary => {
  const dictionary: Record<string, string> = {};
  const owners = new Map<string, string>();
  const available = readdirSync(CATALOG_DIRECTORY).filter((name) => name.endsWith('.json'));
  const selected = catalogFiles
    ? catalogFiles.map((name) => (name.endsWith('.json') ? name : name + '.json'))
    : available;
  for (const filename of [...new Set(selected)].sort()) {
    if (!available.includes(filename)) throw new Error('Unknown translation catalog: ' + filename);
    const catalog = JSON.parse(
      readFileSync(resolve(CATALOG_DIRECTORY, filename), 'utf8'),
    ) as unknown;
    if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
      throw new TypeError('Translation catalog must be an object: ' + filename);
    }
    for (const [source, target] of Object.entries(catalog)) {
      if (typeof target !== 'string' || !target.trim()) {
        throw new TypeError('Translation must be a non-empty string: ' + filename + ': ' + source);
      }
      const key = normalizeTranslationText(source);
      const previous = dictionary[key];
      if (previous !== undefined && previous !== target) {
        const previousOwner = owners.get(key);
        if (filename === 'shared-ui.json' && previousOwner !== 'shared-ui.json') continue;
        if (previousOwner === 'shared-ui.json') {
          dictionary[key] = target;
          owners.set(key, filename);
          continue;
        }
        throw new Error('Conflicting translation for ' + JSON.stringify(key) + ' in ' + filename);
      }
      dictionary[key] = target;
      owners.set(key, filename);
    }
  }
  return dictionary;
};
