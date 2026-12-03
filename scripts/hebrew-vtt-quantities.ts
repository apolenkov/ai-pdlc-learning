const russianNumbers = new Map<string, number>();
const addRussian = (value: number, forms: string): void => {
  for (const form of forms.split(' ')) russianNumbers.set(form, value);
};

addRussian(0, 'ноль нуля нулю нулём нулем');
addRussian(
  1,
  'один одна одно одну одного одной одни первом первый первого первая первое первую первой первому первыми первым',
);
addRussian(2, 'два две двух двум двумя вторым второй второго вторая второе');
addRussian(
  3,
  'три трёх трех трём трем тремя третьим третий третьего третья третье третьему третьей третью',
);
addRussian(4, 'четыре четырёх четырех четырем четырьмя четвёртый четвертый четвертого');
addRussian(5, 'пять пяти пятью пятый пятого');
addRussian(6, 'шесть шести шестью шестой шестого');
addRussian(7, 'семь семи семью седьмой седьмого');
addRussian(8, 'восемь восьми восьмью восьмой восьмого');
addRussian(9, 'девять девяти девятью девятый девятого');
addRussian(10, 'десять десяти десятый десятого');
addRussian(11, 'одиннадцать одиннадцати');
addRussian(12, 'двенадцать двенадцати');
addRussian(13, 'тринадцать тринадцати');
addRussian(14, 'четырнадцать четырнадцати');
addRussian(15, 'пятнадцать пятнадцати');
addRussian(16, 'шестнадцать шестнадцати');
addRussian(17, 'семнадцать семнадцати');
addRussian(18, 'восемнадцать восемнадцати');
addRussian(19, 'девятнадцать девятнадцати');
for (const [value, forms] of [
  [20, 'двадцать двадцати'],
  [30, 'тридцать тридцати'],
  [40, 'сорок сорока'],
  [50, 'пятьдесят пятидесяти'],
  [60, 'шестьдесят шестидесяти'],
  [70, 'семьдесят семидесяти'],
  [80, 'восемьдесят восьмидесяти'],
  [90, 'девяносто девяноста'],
  [100, 'сто ста'],
  [200, 'двести двухсот'],
  [300, 'триста трёхсот трехсот'],
  [400, 'четыреста четырёхсот четырехсот'],
  [500, 'пятьсот пятисот'],
  [600, 'шестьсот шестисот'],
  [700, 'семьсот семисот'],
  [800, 'восемьсот восьмисот'],
  [900, 'девятьсот девятисот'],
] as const)
  addRussian(value, forms);

const hebrewNumbers = new Map<string, number>();
const addHebrew = (value: number, forms: string): void => {
  for (const form of forms.split(' ')) hebrewNumbers.set(form, value);
};
addHebrew(0, 'אפס');
addHebrew(1, 'ראשון ראשונה הראשון הראשונה אחד אחת');
addHebrew(2, 'שנית שני שנייה השנייה השני שתיים שתים שניים שתי');
addHebrew(3, 'שלישי שלישית השלישי השלישית שלושת שלושה שלוש');
addHebrew(4, 'רביעי רביעית הרביעי הרביעית ארבעת ארבעה ארבע');
addHebrew(5, 'חמישי חמישית החמישי החמישית חמשת חמישה חמש');
addHebrew(6, 'שישי שישית השישי השישית ששת שישה שש');
addHebrew(7, 'שביעי שביעית השביעי השביעית שבעת שבעה שבע');
addHebrew(8, 'שמיני שמינית השמיני השמינית שמונת שמונה');
addHebrew(9, 'תשיעי תשיעית התשיעי התשיעית תשעת תשעה תשע');
addHebrew(10, 'עשירי עשירית העשירי העשירית עשרת עשרה עשר');
addHebrew(11, 'אחד-עשר אחת-עשרה');
addHebrew(12, 'שנים-עשר שתים-עשרה');
addHebrew(13, 'שלושה-עשר שלוש-עשרה');
addHebrew(14, 'ארבעה-עשר ארבע-עשרה');
addHebrew(15, 'חמישה-עשר חמש-עשרה');
addHebrew(16, 'שישה-עשר שש-עשרה');
addHebrew(17, 'שבעה-עשר שבע-עשרה');
addHebrew(18, 'שמונה-עשר שמונה-עשרה');
addHebrew(19, 'תשעה-עשר תשע-עשרה');
for (const [value, forms] of [
  [20, 'עשרים'],
  [30, 'שלושים'],
  [40, 'ארבעים'],
  [50, 'חמישים'],
  [60, 'שישים'],
  [70, 'שבעים'],
  [80, 'שמונים'],
  [90, 'תשעים'],
  [100, 'מאה'],
  [200, 'מאתיים'],
  [300, 'שלוש-מאות'],
  [400, 'ארבע-מאות'],
  [500, 'חמש-מאות'],
  [600, 'שש-מאות'],
  [700, 'שבע-מאות'],
  [800, 'שמונה-מאות'],
  [900, 'תשע-מאות'],
] as const)
  addHebrew(value, forms);

const scales = {
  ru: new Map([
    ['тысяча', 1_000],
    ['тысячи', 1_000],
    ['тысяч', 1_000],
    ['тысяче', 1_000],
    ['тысячу', 1_000],
    ['миллион', 1_000_000],
    ['миллиона', 1_000_000],
    ['миллионов', 1_000_000],
    ['миллионе', 1_000_000],
  ]),
  he: new Map([
    ['אלף', 1_000],
    ['אלפים', 1_000],
    ['מיליון', 1_000_000],
    ['מיליונים', 1_000_000],
  ]),
};

const numericLiteral = (token: string): number | undefined => {
  if (!/^\d+(?:(?:[ \u00a0\u202f]|,|\.)\d{3})*(?:[,.]\d+)?$/u.test(token)) return undefined;
  const normalized = token.replace(/[\u00a0\u202f ]/gu, '');
  const value =
    /,\d{3}(?:,\d{3})*$/u.test(normalized) || /\.\d{3}(?:\.\d{3})*$/u.test(normalized)
      ? normalized.replace(/[,.]/gu, '')
      : normalized.replace(',', '.');
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

// Punctuation terminates a spoken number. Keep grouped digits together first so
// that thousands separators do not split a single amount into several values.
const captionTokens = (text: string): string[] =>
  text
    .toLowerCase()
    .match(
      /(?:[א-ת]-?)?\d+(?:[, \u00a0\u202f]\d{3})*(?:[,.]\d+)?|[\p{L}][\p{L}\d-]*|[,;:.!?—–]/gu,
    ) ?? [];

const standaloneQuantity = (
  word: string,
  previous: string,
  language: 'he' | 'ru',
): number | undefined => {
  if (language === 'ru') return ['полтора', 'полторы'].includes(word) ? 1.5 : undefined;
  if (word === 'חצי') return previous.endsWith('חודש') ? 1.5 : 0.5;
  if (word === 'חודשיים') return 2;
  return undefined;
};

const parseNumbers = (
  text: string,
  language: 'ru' | 'he',
  words: Map<string, number>,
): number[] => {
  const tokens = captionTokens(text);
  const found: number[] = [];
  let current = 0;
  let total = 0;
  let inNumber = false;

  const finish = (): void => {
    if (inNumber) found.push(total + current);
    current = 0;
    total = 0;
    inNumber = false;
  };

  for (const [index, token] of tokens.entries()) {
    const previous = tokens[index - 1] ?? '';
    const word = language === 'he' ? token.replace(/^ו/u, '') : token;
    const quantity = standaloneQuantity(word, previous, language);
    if (quantity !== undefined) {
      finish();
      found.push(quantity);
      continue;
    }

    const literal = numericLiteral(token.replace(/^[א-ת]-?(?=\d)/u, ''));
    if (literal !== undefined) {
      finish();
      current = literal;
      inNumber = true;
      continue;
    }
    const wordValue = words.get(word);
    const scale = scales[language].get(word);

    if (language === 'he' && ['אחד', 'אחת'].includes(word) && ['כל', 'אף'].includes(previous)) {
      finish();
    } else if (wordValue !== undefined) {
      current += wordValue;
      inNumber = true;
    } else if (scale !== undefined) {
      total += (current || 1) * scale;
      current = 0;
      inNumber = true;
    } else {
      finish();
    }
  }

  finish();
  return found;
};

const parseRussianCaptionNumbers = (text: string): number[] =>
  parseNumbers(text, 'ru', russianNumbers);

const parseHebrewCaptionNumbers = (text: string): number[] =>
  parseNumbers(text, 'he', hebrewNumbers);

export const compareCaptionQuantities = (
  source: string,
  translated: string,
): { checked: boolean; sourceValues: number[]; translatedValues: number[]; matches: boolean } => {
  const quantitativeContext =
    /(?:₽|рубл|процент|месяц|год|лет|плат[её]ж|сумм|тысяч|миллион|обращен|в неделю)/iu;
  if (!quantitativeContext.test(source))
    return { checked: false, sourceValues: [], translatedValues: [], matches: true };

  const sourceValues = parseRussianCaptionNumbers(source);
  const translatedValues = parseHebrewCaptionNumbers(translated);
  return {
    checked: true,
    sourceValues,
    translatedValues,
    matches: JSON.stringify(sourceValues) === JSON.stringify(translatedValues),
  };
};
