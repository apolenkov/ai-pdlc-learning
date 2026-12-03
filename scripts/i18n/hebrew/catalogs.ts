import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeTranslationText, type TranslationDictionary } from '../core.ts';

const directory = (root: string): string => join(root, 'scripts/i18n/hebrew/catalogs');
const stem = (page: string): string => page.replace(/\.html$/u, '').replaceAll('/', '__');

export const hasHebrewPage = (page: string, root: string): boolean =>
  existsSync(join(directory(root), stem(page) + '-01.json'));

const loadParts = (folder: string, files: string[], name: string): TranslationDictionary => {
  const translations: Record<string, string> = {};
  for (const file of files) {
    if (file.replace(/-\d+\.json$/u, '') !== name) continue;
    const catalog: unknown = JSON.parse(readFileSync(join(folder, file), 'utf8'));
    if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog))
      throw new TypeError('Invalid Hebrew catalog: ' + file);
    for (const [source, value] of Object.entries(catalog)) {
      if (typeof value !== 'string' || !value.trim())
        throw new TypeError('Empty Hebrew translation: ' + file + ': ' + source);
      const key = normalizeTranslationText(source);
      if (Object.hasOwn(translations, key) && translations[key] !== value)
        throw new Error('Conflicting Hebrew translation: ' + file + ': ' + source);
      translations[key] = value;
    }
  }
  return translations;
};

export const hebrewDictionary = (page: string, root: string): TranslationDictionary => {
  const folder = directory(root);
  const files = readdirSync(folder).sort();
  return { ...loadParts(folder, files, 'shared'), ...loadParts(folder, files, stem(page)) };
};
