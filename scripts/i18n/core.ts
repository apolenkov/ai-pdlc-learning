export type TranslationDictionary = Readonly<Record<string, string>>;

const PROTECTED_TREE_KEYS =
  /^(?:command|code|path|url|href|src|id|anchor|slug|parameter|flag|placeholderValue)$/iu;

/** Match source text independent of line breaks, indentation, or HTML non-breaking spaces. */
export const normalizeTranslationText = (value: string): string =>
  value
    .replace(/&nbsp;|&#160;|&#x0*a0;/giu, ' ')
    .replace(/\u00a0/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/&quot;/gu, '"')
    .replace(/&#39;|&apos;/gu, "'")
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&#(\d+);/gu, (_entity, decimal: string) =>
      String.fromCodePoint(Number.parseInt(decimal, 10)),
    )
    .replace(/&#x([\da-f]+);/giu, (_entity, hexadecimal: string) =>
      String.fromCodePoint(Number.parseInt(hexadecimal, 16)),
    )
    .replace(/[\t\n\r ]+/gu, ' ')
    .trim()
    .normalize('NFC');

export const findTranslation = (
  value: string,
  dictionary: TranslationDictionary,
): string | undefined => {
  const key = normalizeTranslationText(value);
  return Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;
};

/** Translate dynamic learner data without changing commands, paths, identifiers, or structure. */
export function translateTree<Value>(value: Value, dictionary: TranslationDictionary): Value;
export function translateTree(value: unknown, dictionary: TranslationDictionary): unknown {
  if (typeof value === 'string') return findTranslation(value, dictionary) ?? value;
  if (Array.isArray(value)) return value.map((item: unknown) => translateTree(item, dictionary));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        PROTECTED_TREE_KEYS.test(key) ? item : translateTree(item, dictionary),
      ]),
    );
  }
  return value;
}
