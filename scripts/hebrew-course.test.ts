import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { normalizeTranslationText } from './i18n/core.ts';
import { compareCaptionQuantities } from './hebrew-vtt-quantities.ts';
import { GUIDE_VIDEOS } from './guide-video.ts';
import { buildLearningSite } from './build-learning-pages.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const text = (file: string) => readFile(file, 'utf8');

const protectedBlocks = (html: string): string[] =>
  (html.match(/<(pre|code)\b[^>]*>[\s\S]*?<\/\1>/giu) ?? []).map((block) => {
    // The renderer marks learner-authored prose that is intended for copying.
    const marker =
      /^<(?:pre\b[^>]*\sdata-i18n-pre="(?:prompt|template)"|code\b[^>]*\sdata-i18n-inline="prompt")/u;
    if (!marker.test(block)) return block;
    return block.replace(/(>)[^<>]+(?=<)/gu, '$1');
  });

const isChapter = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && 'title' in value;

const chapterList = async (path: string): Promise<Record<string, unknown>[]> => {
  const parsed: unknown = JSON.parse(await text(path));
  assert.ok(Array.isArray(parsed) && parsed.every(isChapter), path);
  return parsed;
};

const captions = (source: string) =>
  source
    .trim()
    .split(/\r?\n\r?\n/u)
    .filter((block) => block.includes('-->'))
    .map((block) => {
      const lines = block.split(/\r?\n/u);
      const time = lines.findIndex((line) => line.includes('-->'));
      return { header: lines.slice(0, time + 1), value: lines.slice(time + 1).join(' ') };
    });

// Match whole technical names, including CLI flags, filenames and directory separators.
// A group of adjacent Latin words in the original must occur as one phrase in Hebrew.
const latinWord = /(?:--?|[.@])?[A-Za-z][A-Za-z0-9]*(?:[./_+#-]+[A-Za-z0-9]+)*[+/]*/gu;
const latinTerms = (value: string): string[] =>
  [...value.matchAll(latinWord)].map(([term]) => term);
const protectedPhrases = (source: string): string[] => {
  const phrase = new RegExp(latinWord.source + '(?: ' + latinWord.source + ')*', 'gu');
  return [...source.matchAll(phrase)].map(([term]) => term);
};

const literalIdentifiers = (source: string): string[] =>
  [
    ...source.matchAll(
      /`([^`]+)`|(?:граница-[бв]|другая-граница|черновик\.txt|(?:без|с)-git|ФТ-\d+|Проверка Pull|Первая версия intent|<(?:REPOSITORY_LINK|STEP_3_REQUEST_LINK)>)/gu,
    ),
  ].map(([match, code]) => code ?? match);

const foreignCurrency = /₪|ש[״"']ח|(?<![א-ת])[בהלוכ]{0,2}שקל(?:ים|י)?(?![א-ת])/u;

const numbers = (value: string): string[] =>
  (value.match(/\d+(?:[ \u00a0\u202f,]\d{3}(?!\d))*(?:[.,]\d+)?/gu) ?? [])
    .map((number) => number.replace(/[ \u00a0\u202f,](?=\d{3}(?:\D|$))/gu, '').replace(',', '.'))
    .sort();

const missingTerms = (source: string, translated: string): string[] => {
  // Catalog keys collapse whitespace, while copyable translations retain their line breaks.
  const normalized = normalizeTranslationText(translated);
  const expectedSource = source
    .replaceAll('<ССЫЛКА_НА_РЕПОЗИТОРИЙ>', '<REPOSITORY_LINK>')
    .replaceAll('<ССЫЛКА_НА_ЗАПРОС_ШАГА_3>', '<STEP_3_REQUEST_LINK>');
  const terms = [...protectedPhrases(expectedSource), ...literalIdentifiers(expectedSource)];
  const missing = [...new Set(terms)].filter((term) => {
    const expected = expectedSource.split(term).length - 1;
    return normalized.split(term).length - 1 < expected;
  });
  if (
    /^Скопировать: (?:git|openspec|npm|cd|printf|mkdir|node|touch|if|New-Item|cat)\b/u.test(source)
  ) {
    if (translated !== 'העתקה: ' + source.slice('Скопировать: '.length))
      missing.push('copied command');
  } else {
    const prose = literalIdentifiers(expectedSource).reduce(
      (value, id) => value.replaceAll(id, ''),
      translated,
    );
    if (/\p{Script=Cyrillic}/u.test(prose)) missing.push('untranslated prose');
  }
  // A hyphen attaching a Russian or Hebrew prefix to a name is not a CLI flag.
  const sourceTerms = latinTerms(
    expectedSource.replace(/([\p{Script=Cyrillic}])[-־](?=[A-Za-z.@])/gu, '$1'),
  );
  const targetTerms = latinTerms(
    translated.replace(/([א-ת\p{Script=Cyrillic}])[-־](?=[A-Za-z.@])/gu, '$1'),
  );
  if (sourceTerms.sort().join('|') !== targetTerms.sort().join('|')) missing.push('Latin tokens');
  const sourceTerminals = source.match(/терминал/giu) ?? [];
  const translatedTerminals = translated.match(/טרמינל|מסוף|קונסולה/gu) ?? [];
  if (/В терминале/iu.test(source) && translatedTerminals.length === 0) missing.push('terminal');
  if (translatedTerminals.length > sourceTerminals.length) missing.push('extra terminal label');
  if (numbers(source).join('|') !== numbers(translated).join('|')) missing.push('numbers');
  const rubles = source.match(/₽|рубл[а-яё]*|руб\./giu) ?? [];
  const hebrewRubles = translated.match(/₽|רובל(?:ים)?/gu) ?? [];
  if (foreignCurrency.test(translated) || hebrewRubles.length < rubles.length)
    missing.push('currency');
  return missing;
};

await test('Hebrew catalogs preserve Latin terms, code literals and numbers from the source', async () => {
  const dir = 'scripts/i18n/hebrew/catalogs';
  const failures: string[] = [];
  for (const file of (await readdir(dir)).sort()) {
    const catalog: unknown = JSON.parse(await text(join(dir, file)));
    assert.ok(catalog && typeof catalog === 'object' && !Array.isArray(catalog), file);
    for (const [source, translated] of Object.entries(catalog)) {
      assert.ok(typeof translated === 'string', file);
      const missing = missingTerms(source, translated);
      if (missing.length) failures.push(JSON.stringify({ file, source, missing }));
    }
  }
  assert.equal(failures.length, 0, failures.join('\n'));
});

await test('spoken amounts and fractions remain comparable after localization', () => {
  const amount = compareCaptionQuantities('сто миллионов один рубль', '100,000,001 רובל');
  assert.deepEqual(amount.sourceValues, [100_000_001]);
  assert.deepEqual(amount.translatedValues, amount.sourceValues);
  assert.equal(compareCaptionQuantities('полтора месяца', 'חצי חודש').matches, false);
  assert.equal(compareCaptionQuantities('двести сорок месяцев', '44 חודשים').matches, false);
});

await test('every published Hebrew track preserves the original cue and chapter timing', async () => {
  const films = [
    ...GUIDE_VIDEOS,
    {
      vtt: 'video/landing-route/landing-route.vtt',
      chapters: 'video/landing-route/landing-route.chapters.json',
    },
  ];
  const landing = 'video/landing-route/landing-route.chapters';
  const chapterCues = captions(await text(landing + '.vtt'));
  const translatedCues = captions(await text(landing + '.he.vtt'));
  assert.deepEqual(
    translatedCues.map(({ header }) => header),
    chapterCues.map(({ header }) => header),
  );
  assert.ok(translatedCues.every(({ value }) => /[א-ת]/u.test(value)));
  for (const film of films) {
    const original = captions(await text(film.vtt));
    const hebrew = captions(await text(film.vtt.replace(/\.vtt$/u, '.he.vtt')));
    assert.deepEqual(
      hebrew.map((cue) => cue.header),
      original.map((cue) => cue.header),
      film.vtt,
    );
    assert.ok(
      hebrew.every((cue) => /[א-ת]/u.test(cue.value)),
      film.vtt,
    );
    for (const [index, cue] of original.entries()) {
      const value = hebrew[index]!.value;
      const at = film.vtt + ' cue ' + (index + 1);
      const quantity = compareCaptionQuantities(cue.value, value);
      assert.deepEqual(quantity.translatedValues, quantity.sourceValues, at);
      // Compare written digits as well on cues outside a financial context.
      if (!quantity.checked) {
        const actual = numbers(value);
        for (const expected of numbers(cue.value)) assert.ok(actual.includes(expected), at);
      }
      assert.ok(!foreignCurrency.test(value), at);
      if (/рубл|₽/iu.test(cue.value)) assert.match(value, /רובל|₽/u, at);
    }
    const ru = await chapterList(film.chapters);
    const he = await chapterList(film.chapters.replace(/\.json$/u, '.he.json'));
    assert.equal(he.length, ru.length);
    for (const [index, chapter] of he.entries()) {
      const source = ru[index]!;
      assert.deepEqual(chapter, { ...source, title: chapter.title, chapter: chapter.chapter });
      assert.ok(typeof chapter.title === 'string' && chapter.title.length > 0);
      if (typeof source.title === 'string' && /[А-Яа-яЁё]/u.test(source.title)) {
        assert.match(chapter.title, /[א-ת]/u, film.chapters);
      }
    }
  }
});

await test('the normal build serves Hebrew at each content route with reciprocal language links', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'hebrew-course-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);
  const pages = (await readdir(join(output, 'ru'), { recursive: true })).filter((file) =>
    file.endsWith('.html'),
  );
  let contentPages = 0;
  for (const page of pages) {
    const ru = await text(join(output, 'ru', page));
    if (ru.includes('http-equiv="refresh"')) continue;
    contentPages += 1;
    const he = await text(join(output, 'he', page));
    assert.match(ru, /hreflang="he"/u, page);
    assert.match(he, /<html[^>]*lang="he"[^>]*dir="rtl"/u, page);
    assert.match(he, /lang="he" aria-current="page"/u, page);
    assert.match(he, /hreflang="ru"/u, page);
    assert.match(he, /<title>[^<]*[א-ת][^<]*<\/title>/u, page);
    assert.match(he, /property="og:locale" content="he_IL"/u, page);
    assert.deepEqual(protectedBlocks(he), protectedBlocks(ru), page);
  }
  assert.ok(contentPages > 0);
  for (const folder of ['credit-calculator-intents', 'intent-plan']) {
    const path = join('guides/examples', folder);
    const page = await text(join(output, 'he', path, 'intent-template.html'));
    assert.match(page, /href="intent-template\.md" download/u, path);
    assert.equal(
      await text(join(output, 'he', path, 'intent-template.md')),
      await text(join('docs/pages/sdlc-development', path, 'intent-template.he.md')),
      path,
    );
  }
  const corporate = await text(join(output, 'he/corporate-resources.html'));
  const prompts = [
    ...corporate.matchAll(/<code\b[^>]*data-i18n-inline="prompt"[^>]*>([^<]+)<\/code>/gu),
  ];
  assert.deepEqual(
    prompts.map(([, prompt]) => prompt),
    ['/openspec הצג את מצב השינוי', 'ענו בדיוק: החיבור עובד', 'ענו בדיוק: החיבור עובד'],
  );
  assert.match(corporate, /["״]החיבור עובד["״]/u);
});
