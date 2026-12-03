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

type HtmlTranslationState = {
  protectedDepth: number;
  translatablePreDepth: number;
  translatableInlineDepth: number;
};

const translateTextToken = (
  token: string,
  dictionary: TranslationDictionary,
  state: HtmlTranslationState,
): string => {
  if (state.protectedDepth > 0) return token;
  const result = findTranslation(token, dictionary);
  if (result === undefined) return token;
  const leading = /^\s*/u.exec(token)?.[0] ?? '';
  const trailing = /\s*$/u.exec(token)?.[0] ?? '';
  return leading + escapeText(result) + trailing;
};

const closeProtectedTag = (name: string, token: string, state: HtmlTranslationState): string => {
  if (name === 'pre' && state.translatablePreDepth > 0) state.translatablePreDepth -= 1;
  else if (name === 'code' && state.translatableInlineDepth > 0) state.translatableInlineDepth -= 1;
  else if (
    PROTECTED_ELEMENTS.has(name) &&
    state.protectedDepth > 0 &&
    state.translatablePreDepth === 0 &&
    state.translatableInlineDepth === 0
  )
    state.protectedDepth -= 1;
  return token;
};

const openProtectedTag = (name: string, token: string, state: HtmlTranslationState): string => {
  const markedPre = name === 'pre' && /\bdata-i18n-pre=["'](?:prompt|template)["']/iu.test(token);
  const markedInline = name === 'code' && /\bdata-i18n-inline=["']prompt["']/iu.test(token);
  if (markedPre) state.translatablePreDepth += 1;
  else if (markedInline && state.translatablePreDepth === 0) state.translatableInlineDepth += 1;
  else if (state.translatablePreDepth === 0 && state.translatableInlineDepth === 0) {
    state.protectedDepth += 1;
  }
  return token;
};

const translateTagToken = (
  token: string,
  dictionary: TranslationDictionary,
  state: HtmlTranslationState,
): string => {
  const name = /^<\/?([A-Za-z][\w:-]*)/u.exec(token)?.[1]?.toLowerCase();
  if (!name) return token;
  if (/^<\//u.test(token)) return closeProtectedTag(name, token, state);
  if (PROTECTED_ELEMENTS.has(name)) return openProtectedTag(name, token, state);
  return state.protectedDepth > 0 &&
    state.translatablePreDepth === 0 &&
    state.translatableInlineDepth === 0
    ? token
    : translateTagAttributes(token, dictionary);
};

const translateHtmlToken = (
  token: string,
  dictionary: TranslationDictionary,
  state: HtmlTranslationState,
): string => {
  if (token.startsWith('<!--') || token.startsWith('<!')) return token;
  return token.startsWith('<')
    ? translateTagToken(token, dictionary, state)
    : translateTextToken(token, dictionary, state);
};

/** Translate visible text runs and safe presentation attributes in HTML. */
export const translateHtml = (
  html: string,
  locale: string,
  dictionary: TranslationDictionary,
): string => {
  if (locale === 'ru' || Object.keys(dictionary).length === 0) return html;

  const translatedMarkedPre = html.replace(
    /(<pre\b(?=[^>]*\bdata-i18n-pre=["'](?:prompt|template)["'])[^>]*>)([\s\S]*?)(<\/pre\s*>)/giu,
    (whole, opening: string, body: string, closing: string) => {
      const code = /^(<code\b[^>]*>)([\s\S]*?)(<\/code\s*>)$/iu.exec(body);
      const sourceText = code?.[2] ?? body;
      const targetText = findTranslation(sourceText, dictionary);
      if (targetText === undefined || targetText === sourceText) return whole;
      const translatedBody = code
        ? `${code[1]}${escapeText(targetText)}${code[3]}`
        : escapeText(targetText);
      return `${opening}${translatedBody}${closing}`;
    },
  );

  const state: HtmlTranslationState = {
    protectedDepth: 0,
    translatablePreDepth: 0,
    translatableInlineDepth: 0,
  };
  return translatedMarkedPre.replace(/<!--[\s\S]*?-->|<![^>]*>|<[^>]*>|[^<]+/gu, (token) =>
    translateHtmlToken(token, dictionary, state),
  );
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
