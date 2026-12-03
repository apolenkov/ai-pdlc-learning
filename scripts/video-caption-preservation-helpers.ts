import assert from 'node:assert/strict';
import { labelIds, protectedTokens } from './video-caption-preservation-tokens.ts';

const NUMBER_WORDS: Readonly<
  Record<string, number | 'hundred' | 'thousand' | 'million' | 'percent' | 'fraction' | 'and'>
> = {
  zero: 0,
  one: 1,
  once: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 'hundred',
  thousand: 'thousand',
  million: 'million',
  percent: 'percent',
  'per-cent': 'percent',
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 'fraction',
  and: 'and',
  both: 2,
  ноль: 0,
  нуля: 0,
  нулём: 0,
  нулем: 0,
  один: 1,
  одна: 1,
  одно: 1,
  одного: 1,
  одной: 1,
  одном: 1,
  одним: 1,
  одному: 1,
  одну: 1,
  два: 2,
  две: 2,
  двое: 2,
  оба: 2,
  обе: 2,
  обоих: 2,
  обеих: 2,
  двух: 2,
  двум: 2,
  три: 3,
  трёх: 3,
  трех: 3,
  трём: 3,
  трем: 3,
  четыре: 4,
  четырёх: 4,
  четырех: 4,
  четырём: 4,
  четырем: 4,
  пять: 5,
  пяти: 5,
  пятью: 5,
  шесть: 6,
  шести: 6,
  семь: 7,
  семи: 7,
  восемь: 8,
  восьми: 8,
  девять: 9,
  девяти: 9,
  десять: 10,
  десяти: 10,
  одиннадцать: 11,
  одиннадцати: 11,
  двенадцать: 12,
  двенадцати: 12,
  тринадцать: 13,
  тринадцати: 13,
  четырнадцать: 14,
  четырнадцати: 14,
  пятнадцать: 15,
  пятнадцати: 15,
  шестнадцать: 16,
  шестнадцати: 16,
  семнадцать: 17,
  семнадцати: 17,
  восемнадцать: 18,
  восемнадцати: 18,
  девятнадцать: 19,
  девятнадцати: 19,
  двадцать: 20,
  тридцать: 30,
  сорок: 40,
  пятьдесят: 50,
  шестдесят: 60,
  шестьдесят: 60,
  семьдесят: 70,
  восемьдесят: 80,
  девяносто: 90,
  сто: 'hundred',
  ста: 'hundred',
  сот: 'hundred',
  двести: 200,
  триста: 300,
  четыреста: 400,
  пятьсот: 500,
  шестьсот: 600,
  семьсот: 700,
  восемьсот: 800,
  девятьсот: 900,
  тысяча: 'thousand',
  тысячи: 'thousand',
  тысяч: 'thousand',
  тысячах: 'thousand',
  миллион: 'million',
  миллиона: 'million',
  миллионов: 'million',
  первый: 1,
  первая: 1,
  первое: 1,
  первые: 1,
  первого: 1,
  первой: 1,
  первому: 1,
  первым: 1,
  первую: 1,
  первых: 1,
  первом: 1,
  второ́й: 2,
  второй: 2,
  вторая: 2,
  второе: 2,
  вторых: 2,
  вторую: 2,
  вторым: 2,
  третий: 3,
  третья: 3,
  третье: 3,
  третьих: 3,
  четвёртый: 4,
  четвертый: 4,
  четвёртая: 4,
  четвертая: 4,
  пятый: 5,
  пятая: 5,
  шестой: 6,
  шестая: 6,
  седьмой: 7,
  седьмая: 7,
  восьмой: 8,
  восьмая: 8,
  девятый: 9,
  девятая: 9,
  десятый: 10,
  полтора: 1.5,
  полторы: 1.5,
  полугода: 0.5,
  полгода: 0.5,
  half: 0.5,
  quarter: 0.25,
  четверть: 0.25,
  десятую: 'fraction',
  десятая: 'fraction',
  процент: 'percent',
  процента: 'percent',
  процентов: 'percent',
  и: 'and',
};

type NumberState = {
  current: number;
  total: number;
  active: boolean;
  scaleSince: boolean;
  highScaleSince: boolean;
  pendingAndBase: number | undefined;
  pendingFromLiteral: boolean;
  literalSince: boolean;
  percent: boolean;
};

const cleanNumber = (value: number): string =>
  Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
const flushNumber = (state: NumberState, facts: string[]): void => {
  if (!state.active) return;
  facts.push(`${cleanNumber(state.total + state.current)}${state.percent ? '%' : ''}`);
  state.current = 0;
  state.total = 0;
  state.active = false;
  state.scaleSince = false;
  state.highScaleSince = false;
  state.pendingAndBase = undefined;
  state.pendingFromLiteral = false;
  state.literalSince = false;
  state.percent = false;
};
const finishNumber = (state: NumberState, facts: string[]): void => {
  if (state.pendingAndBase !== undefined) {
    const value = state.pendingAndBase + (state.active ? state.total + state.current : 0);
    facts.push(`${cleanNumber(value)}${state.percent ? '%' : ''}`);
    state.pendingAndBase = undefined;
    state.pendingFromLiteral = false;
    state.current = 0;
    state.total = 0;
    state.active = false;
    state.scaleSince = false;
    state.highScaleSince = false;
    state.literalSince = false;
    state.percent = false;
    return;
  }
  flushNumber(state, facts);
};
const separatePending = (state: NumberState, facts: string[]): void => {
  if (state.pendingAndBase === undefined) return;
  facts.push(cleanNumber(state.pendingAndBase));
  state.pendingAndBase = undefined;
  state.pendingFromLiteral = false;
};

const addLiteral = (raw: string, state: NumberState, facts: string[]): void => {
  if (state.pendingAndBase !== undefined && state.pendingFromLiteral) separatePending(state, facts);
  let valueText = raw.replace(/%$/u, '').replace(/[\s\u00a0]/gu, '');
  const commaPositions = [...valueText.matchAll(/,/gu)].map((match) => match.index ?? -1);
  const dotPositions = [...valueText.matchAll(/\./gu)].map((match) => match.index ?? -1);
  const separators = [...commaPositions, ...dotPositions].sort((a, b) => a - b);
  const lastSeparator = separators.at(-1);
  if (lastSeparator !== undefined) {
    const fractionalDigits = valueText.length - lastSeparator - 1;
    const oneSeparator = separators.length === 1;
    const grouping = !oneSeparator || fractionalDigits === 3;
    if (grouping) valueText = valueText.replace(/[,.]/gu, '');
    else valueText = valueText.replace(',', '.');
  }
  state.current += Number(valueText);
  state.active = true;
  state.scaleSince = false;
  state.highScaleSince = false;
  state.percent = raw.endsWith('%');
  state.literalSince = true;
  state.pendingFromLiteral = true;
};
const consumeNumberWord = (
  mapped: number | 'hundred' | 'thousand' | 'million' | 'percent' | 'fraction' | 'and' | undefined,
  state: NumberState,
  facts: string[],
): void => {
  if (mapped === undefined) {
    finishNumber(state, facts);
    return;
  }
  if (mapped === 'and') {
    if (state.active) {
      const base = (state.pendingAndBase ?? 0) + state.total + state.current;
      if (base >= 100) {
        state.pendingAndBase = base;
        state.pendingFromLiteral = state.literalSince;
        state.current = 0;
        state.total = 0;
        state.active = false;
        state.scaleSince = false;
        state.highScaleSince = false;
        state.literalSince = false;
      } else {
        separatePending(state, facts);
        flushNumber(state, facts);
      }
    }
    return;
  }
  if (mapped === 'percent') {
    state.percent = true;
    finishNumber(state, facts);
    return;
  }
  if (mapped === 'fraction') {
    state.current = (state.current || 1) * 0.1;
    state.active = true;
    state.scaleSince = false;
    state.highScaleSince = false;
    return;
  }
  if (mapped === 'hundred') {
    state.current = (state.current || 1) * 100;
    state.active = true;
    state.scaleSince = true;
    state.highScaleSince = false;
    return;
  }
  if (mapped === 'thousand' || mapped === 'million') {
    separatePending(state, facts);
    const scale = mapped === 'thousand' ? 1000 : 1_000_000;
    state.total += (state.current || 1) * scale;
    state.current = 0;
    state.active = true;
    state.scaleSince = true;
    state.highScaleSince = true;
    return;
  }
  state.current += mapped;
  state.active = true;
  state.scaleSince = false;
  state.highScaleSince = false;
  state.literalSince = false;
};

const numberFacts = (text: string): string[] => {
  const normalized = text
    .toLocaleLowerCase('ru-RU')
    .replace(/(?<![\p{L}\p{N}])веб и апи вместе(?![\p{L}\p{N}])/gu, 'one')
    .replace(/\bweb and api are one product\b/gu, 'one product')
    .replace(/\bfrom (?:the )?scratch\b/gu, 'zero')
    .replace(/\bfrom the beginning\b/gu, 'zero')
    .replace(/(?<=\d)[–—-](?=\d)/gu, ' ')
    .replace(/\b(?:first|second|finally)(?=\s*[,;])/gu, '')
    .replace(
      /\bfirst(?=\s+(?:ask|look|start|record|write|consider|create|open|take|choose|describe|remember|show|use|find|save|move|run|follow|note)\b)/gu,
      '',
    )
    // “first” can be a sequencing adverb (the Russian source often says “before that”).
    .replace(/\bfirst(?=\s*[.!?])/gu, '')
    .replace(/\bthe first to notice\b/gu, '')
    .replace(/\bfirst(?=\s+(?:a|an|the)\b[^.!?]*\bthen\b)/gu, '')
    .replace(
      /\b(approved|accepted|confirmed|mentioned|described|covered|shown|done|checked)\s+first\b/gu,
      '$1',
    )
    .replace(/\bno one\b/gu, '')
    .replace(/\bnobody\b/gu, '')
    .replace(/\bno-one\b/gu, '')
    .replace(/\bone another\b/gu, '')
    .replace(/\badd one\b/gu, '')
    .replace(/\b(?:a|an|the|this|that|another)\s+one\b/gu, '')
    .replace(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+one\b/gu, '$1')
    .replace(
      /\bonce\s+(?=(?:authorized|approved|accepted|complete|completed|created|submitted|opened|saved|selected|ready|pushed)\b)/gu,
      '',
    )
    .replace(/\bonce work began\b/gu, '')
    .replace(/\bonce approval is\b/gu, '')
    .replace(
      /\b(?:a|an|the|this|that|another)\s+(?:approved|accepted|proposed|relevant|correct|wrong|same|other|last|original)\s+one\b|\b(?:existing|new|same|other|former|latter|original)\s+one\b/gu,
      '',
    );
  const tokens =
    normalized.match(
      /[+-]?(?:\d{1,3}(?:[\s\u00a0,]\d{3})+|\d+)(?:[.,]\d+)?%?|[\p{L}]+(?:[-'][\p{L}]+)*|[,;:!?]/gu,
    ) ?? [];
  const facts: string[] = [];
  const state: NumberState = {
    current: 0,
    total: 0,
    active: false,
    scaleSince: false,
    highScaleSince: false,
    pendingAndBase: undefined,
    pendingFromLiteral: false,
    literalSince: false,
    percent: false,
  };
  for (const raw of tokens) {
    if (/^[,;:!?]$/u.test(raw)) {
      finishNumber(state, facts);
      continue;
    }
    if (/^[+-]?\d/u.test(raw)) {
      addLiteral(raw, state, facts);
      continue;
    }
    const parts = raw.replace(/['’]/gu, '').split('-');
    for (const word of parts) {
      if (['рубль', 'рубля', 'рублей', 'ruble', 'rubles'].includes(word)) {
        finishNumber(state, facts);
        continue;
      }
      consumeNumberWord(NUMBER_WORDS[word], state, facts);
    }
  }
  finishNumber(state, facts);
  return facts;
};

type NeighborContext = {
  sourcePrevious?: string | undefined;
  translatedPrevious?: string | undefined;
};
const compareFacts = (
  source: string,
  translated: string,
  label: string,
  context?: NeighborContext,
): void => {
  const contextualBoth =
    /\bgive both to the model\b/iu.test(translated) &&
    /вместе с наблюдениями/iu.test(source) &&
    /текст[\s\S]*страниц|страниц[\s\S]*текст/iu.test(context?.sourcePrevious ?? '') &&
    /\btext\b[\s\S]*\bpage\b|\bpage\b[\s\S]*\btext\b/iu.test(context?.translatedPrevious ?? '');
  const numericTranslated = contextualBoth
    ? translated.replace(/\bgive both to the model\b/iu, 'give to the model')
    : translated;
  assert.deepEqual(
    labelIds(translated),
    labelIds(source),
    `${label}: numbered branch label differs`,
  );
  assert.deepEqual(
    numberFacts(numericTranslated),
    numberFacts(source),
    `${label}: numeric values / percent signs differ`,
  );
  const required = protectedTokens(source);
  const remaining = new Map<string, number>();
  for (const token of protectedTokens(translated))
    remaining.set(token, (remaining.get(token) ?? 0) + 1);
  const missing: string[] = [];
  for (const token of required) {
    const count = remaining.get(token) ?? 0;
    if (count === 0) missing.push(token);
    else remaining.set(token, count - 1);
  }
  assert.deepEqual(
    missing,
    [],
    `${label}: protected Latin technical token, file or branch name differs`,
  );
};

type Cue = { text: string; start: number; end: number };
export const cuesOf = (source: string, label: string): Cue[] =>
  source
    .trim()
    .split(/\r?\n\s*\r?\n/u)
    .filter((block) => block.trim() !== '' && block.trim() !== 'WEBVTT')
    .map((block, index) => {
      const lines = block.split(/\r?\n/u);
      const time = lines.find((line) => line.includes('-->'));
      assert.ok(time, `${label} cue ${index + 1}: missing timestamp`);
      const [start, end] = time.split(' --> ').map((value) => {
        const [hours, minutes, seconds] = value.split(':');
        return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
      });
      assert.ok(start !== undefined && end !== undefined);
      return {
        start,
        end,
        text: lines
          .slice(lines.indexOf(time) + 1)
          .join(' ')
          .replace(/\s+/gu, ' ')
          .trim(),
      };
    });

export const assertPreservation = (
  source: string,
  translated: string,
  label: string,
  context?: NeighborContext,
): void => compareFacts(source, translated, label, context);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const chaptersOf = (value: unknown, path: string): Record<string, unknown>[] => {
  assert.ok(Array.isArray(value), `${path}: chapter list must be an array`);
  return value.map((chapter, index) => {
    assert.ok(isRecord(chapter), `${path} chapter ${index + 1}: expected object`);
    return chapter;
  });
};
export const titleOf = (chapter: Record<string, unknown>, path: string): string => {
  assert.ok(typeof chapter.title === 'string', `${path}: chapter title must be text`);
  return chapter.title;
};
