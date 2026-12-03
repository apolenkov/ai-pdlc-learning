export type TranslationParityIssue = {
  catalog: string;
  source: string;
  target: string;
  reason: 'code' | 'internal-identifier' | 'technical-term' | 'number' | 'unexpected-number';
  expected: string;
  got: string;
};

/** Stable technical vocabulary already used by the course glossary and UI. */
const TECHNICAL_TERMS = [
  'AI PDLC Process Development Team',
  'AI PDLC',
  'OpenSpec',
  'GitLab',
  'GitHub',
  'Git',
  'Markdown',
  'SDD',
  'PDLC',
  'LLM',
  'VS Code',
  'PowerShell',
  'Source Control',
  'Merge Request',
  'Pull Request',
  'MR',
  'PR',
  'ADR',
  'RACI',
  'API',
  'CI/CD',
  'MVP',
  'VTT',
  'JSON',
  'YAML',
  'HTML',
  'SVG',
  'CSS',
  'CLI',
  'Kilo Code',
  'Confluence',
  'Jira',
  'Sentry',
  'GitHub Pages',
  'GitHub Actions',
  'Intent',
  'Spec-driven development',
  'Store',
  'Fork',
  'Clone',
  'Commit',
  'Push',
  'Pull',
  'Merge',
  'Workset',
  'Harness',
  'Dark Factory',
  'User Story',
  'Story Points',
  'Epic',
  'Lead time',
  'Cycle time',
  'Rework',
  'SHA-256',
  'SHA',
  'OpenAI',
  'Claude Code',
  'Codex',
  'Deepgram',
  'ElevenLabs',
] as const;

const termPattern = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${[...TECHNICAL_TERMS]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
    .join('|')})(?![\\p{L}\\p{N}_])`,
  'giu',
);

const codePattern = /`([^`\r\n]+)`|<code\b[^>]*>([\s\S]*?)<\/code>/giu;
const pathPattern = /(?<![\p{L}\p{N}_])(?:\.?[A-Za-z0-9_-]+\/)+[A-Za-z0-9_.-]+/gu;
const filePattern =
  /(?<![\p{L}\p{N}_])\.?[\p{L}\p{N}_-]+\.(?:md|mdx|json|ya?ml|toml|ts|tsx|js|mjs|cjs|html|css|svg|vtt|txt|docx|pdf|png|jpe?g|webp|mp4|sh|py)(?![\p{L}\p{N}_])/giu;
const slugPattern =
  /(?<![\p{L}\p{N}_])[\p{L}][\p{L}\p{N}]*(?:-[\p{L}\p{N}]+){1,}(?![\p{L}\p{N}_])/gu;
const namedIdentifierSuffix =
  /(?:branch|ветк[аеиу]|folder|file|папк[аеиу]|файл[аеиу]?|(?:имя|название)\s+(?:папки|файла))\s*[:–—]?\s*[«“"'`]?$/iu;
const numberPattern =
  /(?<![\p{L}\p{N}_])([+−-]?\d+(?:(?:[ \u00a0]\d{3})+|(?:[.,]\d{3})+)?(?:[.,]\d+)?)(?:\s?(%|‰|°\s?[CF]))?(?![\p{L}\p{N}_])/gu;
const datePattern =
  /(?<!\d)(?:(\d{1,2})[./](\d{1,2})[./](\d{4})|(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4}))(?!\d)/giu;
const monthYearPattern =
  /(?<!\d)(?:(\d{1,2})[./](\d{4})|(January|February|March|April|May|June|July|August|September|October|November|December|январ[яь]|феврал[яь]|март[а-яё]*|апрел[яь]|ма[йя]|июн[яь]|июл[яь]|август[а-яё]*|сентябр[яь]|октябр[яь]|ноябр[яь]|декабр[яь])\s+(\d{4}))(?!\d)/giu;
const MONTH_NUMBER: Readonly<Record<string, string>> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
  январь: '01',
  января: '01',
  февраль: '02',
  февраля: '02',
  март: '03',
  марта: '03',
  марту: '03',
  апрель: '04',
  апреля: '04',
  май: '05',
  мая: '05',
  июнь: '06',
  июня: '06',
  июль: '07',
  июля: '07',
  август: '08',
  августа: '08',
  сентябрь: '09',
  сентября: '09',
  октябрь: '10',
  октября: '10',
  ноябрь: '11',
  ноября: '11',
  декабрь: '12',
  декабря: '12',
};
const NUMBER_WORDS: Readonly<Record<string, string>> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  first: '1',
  second: '2',
  third: '3',
  fourth: '4',
  fifth: '5',
  sixth: '6',
  seventh: '7',
  eighth: '8',
  ninth: '9',
  tenth: '10',
  once: '1',
  same: '1',
  another: '1',
  both: '2',
  pair: '2',
  один: '1',
  одна: '1',
  одно: '1',
  два: '2',
  две: '2',
  три: '3',
  четыре: '4',
  пять: '5',
  шесть: '6',
  семь: '7',
  восемь: '8',
  девять: '9',
  десять: '10',
  одиннадцать: '11',
  двенадцать: '12',
  тринадцать: '13',
  четырнадцать: '14',
  пятнадцать: '15',
  шестнадцать: '16',
  семнадцать: '17',
  восемнадцать: '18',
  девятнадцать: '19',
  двадцать: '20',
  сорок: '40',
  первый: '1',
  первая: '1',
  первое: '1',
  первого: '1',
  первой: '1',
  первом: '1',
  первые: '1',
  второй: '2',
  вторая: '2',
  второе: '2',
  второго: '2',
  вторые: '2',
  третий: '3',
  третья: '3',
  третье: '3',
  третьего: '3',
  третьем: '3',
  четвертый: '4',
  четвертая: '4',
  четвертое: '4',
  пятой: '5',
  пятый: '5',
  пятая: '5',
  шестой: '6',
  седьмой: '7',
};
const numberWordPattern =
  /(?<![\p{L}])(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|once|same|another|both|pair|один|одна|одно|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|двадцать|сорок|перв(?:ый|ая|ое|ого|ой|ом|ые)|втор(?:ой|ая|ое|ого|ые)|треть(?:ий|я|е|его|ем)|четверт(?:ый|ая|ое)|пят(?:ый|ая|ой)|шест(?:ой|ая|ое)|седьм(?:ой|ая|ое))(?![\p{L}])/giu;

const unescapeCode = (value: string): string =>
  value
    .replace(/&quot;/gu, '"')
    .replace(/&#39;|&apos;/gu, "'")
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&amp;/gu, '&');

const all = (pattern: RegExp, text: string): string[] =>
  [...text.matchAll(pattern)].map((match) => match[0]);

const countOf = (text: string, value: string): number => {
  if (!value) return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const at = text.indexOf(value, from);
    if (at < 0) return count;
    count += 1;
    from = at + value.length;
  }
};

const extractPaths = (source: string): string[] => {
  const paths = new Set<string>();
  for (const match of source.matchAll(filePattern)) paths.add(match[0].replace(/[),.;:!?]+$/u, ''));
  for (const match of source.matchAll(pathPattern)) {
    const token = match[0].replace(/[),.;:!?]+$/u, '');
    const start = match.index ?? 0;
    const before = source.slice(Math.max(0, start - 36), start);
    const pathLike = /[._-]/u.test(token) || (token.match(/\//gu)?.length ?? 0) > 1;
    if (pathLike || namedIdentifierSuffix.test(before)) paths.add(token);
  }
  for (const match of source.matchAll(slugPattern)) {
    const token = match[0];
    const start = match.index ?? 0;
    const before = source.slice(Math.max(0, start - 36), start);
    if (namedIdentifierSuffix.test(before)) paths.add(token);
  }
  return [...paths];
};

const normalizedNumber = (raw: string): string => {
  let value = raw.replace(/[ \u00a0]/gu, '').replace(/[−]/gu, '-');
  const separators = [...value.matchAll(/[.,]/gu)];
  if (separators.length) {
    const last = separators.at(-1)!.index;
    const tail = value.slice(last + 1);
    const groups = value.split(/[.,]/u);
    if (
      groups.length > 1 &&
      groups[0]!.length <= 3 &&
      groups.slice(1).every((group) => group.length === 3)
    ) {
      value = value.replace(/[.,]/gu, '');
    } else {
      const integer = value.slice(0, last).replace(/[.,]/gu, '');
      value = integer + '.' + tail;
    }
  }
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : value;
};

const extractNumbers = (source: string, includeWords = false): string[] => {
  const dates = [...source.matchAll(datePattern)];
  const dateValues = dates.map((match) => {
    if (match[4]) return `date:${match[4]}-${match[5]}-${match[6]}`;
    if (match[7])
      return `date:${match[9]}-${MONTH_NUMBER[match[8]!.toLowerCase()]}-${match[7].padStart(2, '0')}`;
    return `date:${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}`;
  });
  const withoutFullDates = source.replace(datePattern, ' ');
  const monthYears = [...withoutFullDates.matchAll(monthYearPattern)];
  const monthYearValues = monthYears.map((match) =>
    match[2]
      ? `month:${match[2]}-${match[1]!.padStart(2, '0')}`
      : `month:${match[4]}-${MONTH_NUMBER[match[3]!.toLowerCase()] ?? MONTH_NUMBER[match[3]!.toLowerCase().replace(/у$/u, 'а')]}`,
  );
  const withoutDates = withoutFullDates.replace(monthYearPattern, ' ');
  const numbers = [...withoutDates.matchAll(numberPattern)].map((match) => {
    const value = normalizedNumber(match[1]!);
    const unit = match[2]?.replace(/\s/gu, '').toLowerCase();
    return unit ? `${value}${unit}` : value;
  });
  const words = includeWords
    ? [...withoutDates.matchAll(numberWordPattern)].map(
        (match) => NUMBER_WORDS[match[0].toLowerCase()]!,
      )
    : [];
  return [...dateValues, ...monthYearValues, ...numbers, ...words];
};

const missingMultiplicity = (expected: string[], actual: string[]): string[] => {
  const actualCounts = new Map<string, number>();
  for (const item of actual) actualCounts.set(item, (actualCounts.get(item) ?? 0) + 1);
  const missing: string[] = [];
  for (const item of expected) {
    const count = actualCounts.get(item) ?? 0;
    if (count > 0) actualCounts.set(item, count - 1);
    else missing.push(item);
  }
  return missing;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const ordinaryEnglishWords = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'but',
  'by',
  'do',
  'for',
  'from',
  'get',
  'go',
  'in',
  'into',
  'is',
  'it',
  'list',
  'not',
  'of',
  'on',
  'or',
  'out',
  'path',
  'the',
  'to',
  'use',
  'via',
  'was',
  'we',
  'will',
  'with',
  'you',
  'your',
  'item',
  'action',
  'folder',
  'previous',
  'takes',
]);
const extractTerms = (source: string): string[] => {
  const terms = new Set(all(termPattern, source).map((term) => term.toLocaleLowerCase('en-US')));
  // Do not require a Unicode word boundary after the Latin run: source copy can
  // attach a Russian explanation to a UI identifier, e.g. Control+клик.
  const latinWords = /(?<![A-Za-z0-9_])[A-Za-z][A-Za-z0-9+#._/-]*/gu;
  const matches = all(latinWords, source).map((token) => token.replace(/[.,;:!?/-]+$/u, ''));
  // Russian prose often embeds project-specific names that cannot be covered by a
  // fixed glossary (for example nginx, kubectl, R1, or a local UI label). Preserve
  // each Latin token when it appears inside a source string that is otherwise Russian.
  const hasRussian = /[А-Яа-яЁё]/u.test(source);
  for (const token of matches) {
    if (
      (hasRussian && !ordinaryEnglishWords.has(token.toLocaleLowerCase('en-US'))) ||
      /[./_+#-]|\d/u.test(token) ||
      /[A-Z].*[A-Z]/u.test(token) ||
      /^[A-Z]{2,}$/u.test(token)
    )
      terms.add(token.toLocaleLowerCase('en-US'));
  }
  const pairPattern =
    /(?<![\p{L}\p{N}_])(?:[A-Z]{2,}|[A-Z][a-z]+)(?:\s+(?:(?:with|for|of|to|and|in|on|the|at)\s+)?(?:[A-Z]{2,}|[A-Z][a-z]+))+(?![\p{L}\p{N}_])/gu;
  for (const phrase of all(pairPattern, source)) terms.add(phrase.toLocaleLowerCase('en-US'));
  return [...terms];
};

const termInTarget = (term: string, target: string): boolean => {
  if (term === 'confluence atlassian') return /\batlassian\s+confluence\b/iu.test(target);
  const stem = escapeRegExp(term).replace(/\\ /gu, '\\s+');
  if (term.endsWith('+')) return new RegExp(`(?<![\\p{L}\\p{N}_])${stem}`, 'iu').test(target);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${stem}(?:s|es)?(?![\\p{L}\\p{N}_])`, 'iu');
  return pattern.test(target);
};

export const checkTranslationPair = (
  catalog: string,
  source: string,
  target: string,
): TranslationParityIssue[] => {
  const issues: TranslationParityIssue[] = [];

  const code = [...source.matchAll(codePattern)].map((match) =>
    unescapeCode(match[1] ?? match[2] ?? ''),
  );
  for (const literal of code) {
    if (countOf(target, literal) < countOf(source, literal))
      issues.push({ catalog, source, target, reason: 'code', expected: literal, got: target });
  }

  for (const literal of extractPaths(source)) {
    if (countOf(target, literal) < countOf(source, literal))
      issues.push({
        catalog,
        source,
        target,
        reason: 'internal-identifier',
        expected: literal,
        got: target,
      });
  }

  const sourceTerms = extractTerms(source);
  const missingTerms = sourceTerms.filter((term) => !termInTarget(term, target));
  for (const term of [...new Set(missingTerms)])
    issues.push({ catalog, source, target, reason: 'technical-term', expected: term, got: target });

  const sourceDigits = extractNumbers(source);
  const targetDigits = extractNumbers(target);
  if (
    sourceDigits.length === targetDigits.length &&
    !missingMultiplicity(sourceDigits, targetDigits).length &&
    sourceDigits.some((value, index) => value !== targetDigits[index])
  ) {
    issues.push({
      catalog,
      source,
      target,
      reason: 'number',
      expected: sourceDigits.join(' → '),
      got: targetDigits.join(' → '),
    });
  }
  const sourceNumbers = extractNumbers(source, true);
  const targetNumbers = extractNumbers(target, true);
  const missingNumbers = missingMultiplicity(sourceNumbers, targetNumbers);
  let oneLike = (target.match(/\b(?:a|an|single|per|each other)\b/giu) ?? []).length;
  for (
    let at = missingNumbers.indexOf('1');
    at >= 0 && oneLike > 0;
    at = missingNumbers.indexOf('1')
  ) {
    missingNumbers.splice(at, 1);
    oneLike -= 1;
  }
  let twoLike = (target.match(/\b(?:other way|duplicate)\b/giu) ?? []).length;
  for (
    let at = missingNumbers.indexOf('2');
    at >= 0 && twoLike > 0;
    at = missingNumbers.indexOf('2')
  ) {
    missingNumbers.splice(at, 1);
    twoLike -= 1;
  }
  for (const number of [...new Set(missingNumbers)])
    issues.push({ catalog, source, target, reason: 'number', expected: number, got: target });
  const unexpectedNumbers = missingMultiplicity(targetDigits, sourceNumbers);
  for (const number of [...new Set(unexpectedNumbers)])
    issues.push({
      catalog,
      source,
      target,
      reason: 'unexpected-number',
      expected: 'no additional numeric value',
      got: number,
    });

  return issues;
};

export const scanTranslationCatalog = (
  catalog: string,
  entries: Readonly<Record<string, string>>,
): TranslationParityIssue[] =>
  Object.entries(entries).flatMap(([source, target]) =>
    checkTranslationPair(catalog, source, target),
  );
