import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

import { fadeDurationOf } from './landing-route-test-support.ts';
import { mediaUrl } from './media-release.ts';

const dir = resolve(import.meta.dirname, '../video/landing-route');
const read = (name: string): string => readFileSync(resolve(dir, name), 'utf8');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const num = (record: Record<string, unknown>, key: string): number => {
  const value = record[key];
  assert.equal(typeof value, 'number', `поле ${key} — число`);
  return Number(value);
};
const parseList = (raw: string): Record<string, unknown>[] => {
  const parsed: unknown = JSON.parse(raw);
  assert.ok(Array.isArray(parsed));
  return parsed.filter(isRecord);
};
const readJson = (name: string): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(read(name));
  assert.ok(isRecord(parsed), `${name}: ожидался объект`);
  return parsed;
};
const r3 = (value: number): number => Number(value.toFixed(3));
const seconds = (value: string): number => {
  const [h, m, s] = value.split(':');
  return r3(Number(h) * 3600 + Number(m) * 60 + Number(s));
};
const vttBlocks = (raw: string): string[][] =>
  raw
    .split(/\n\n+/)
    .map((block) => block.trim().split('\n'))
    .filter((lines) => lines[1]?.includes('-->'));
const startOf = (lines: string[]): number => seconds((lines[1] ?? '').split(' --> ')[0] ?? '');

const chapters = parseList(read('landing-route.chapters.json')).map((c) => ({
  n: num(c, 'n'),
  title: String(c['title']),
  start: num(c, 'start'),
  end: num(c, 'end'),
}));
const durations = parseList(read('film/scenes.json')).map((scene) => num(scene, 'duration'));
const total = r3(durations.reduce((sum, value) => sum + value, 0));

// Chapters follow the order of the public home page.
const TITLES = ['Главная', 'Карта PDLC', 'Намерение и план', 'Анализ', 'Справка'];

await test('landing-route: 5 глав по порядку публичной главной', () => {
  assert.deepEqual(
    chapters.map((c) => c.title),
    TITLES,
  );
  assert.deepEqual(
    chapters.map((c) => c.n),
    [1, 2, 3, 4, 5],
  );
});

await test('landing-route: главы смежны, начинаются со стартов сцен и кончаются концом ролика', () => {
  let t = 0;
  chapters.forEach((c, i) => {
    assert.equal(c.start, r3(t), `глава ${String(c.n)}: старт сцены`);
    t += durations[i] ?? 0;
    assert.equal(c.end, r3(t), `глава ${String(c.n)}: конец сцены`);
  });
  assert.equal(chapters.at(-1)?.end, total);
});

await test('landing-route: манифест совпадает с MEDIA.sha256, субтитрами и главами', () => {
  const manifest = readJson('video-manifest.json');
  const master = manifest['master'];
  const poster = manifest['poster'];
  assert.ok(isRecord(master) && isRecord(poster));
  const sums = new Map(
    read('MEDIA.sha256')
      .trim()
      .split('\n')
      .map((line) => line.trim().split(/\s+/u))
      .map(([sum, ...file]) => [file.join(' '), sum ?? ''] as const),
  );
  const sha256 = String(manifest['sha256']);
  assert.equal(sums.get('./film/renders/final/landing-route-720p.mp4'), sha256);
  assert.equal(sums.get('./film/renders/final/landing-route-1080p.mp4'), master['sha256']);
  assert.equal(sums.get('./landing-route-poster.webp'), poster['sha256']);
  // The player takes the poster and both tracks from this directory: each pin matches the file in Git.
  const tracks = manifest['tracks'];
  assert.ok(isRecord(tracks));
  // The player needs all three tracks under these names; an empty tracks object must fail.
  const TRACKS: Record<string, string> = {
    captions: 'landing-route.vtt',
    chapters: 'landing-route.chapters.vtt',
    chaptersJson: 'landing-route.chapters.json',
  };
  assert.deepEqual(Object.keys(tracks).sort(), Object.keys(TRACKS).sort());
  for (const [key, file] of Object.entries(TRACKS)) {
    const track: unknown = tracks[key];
    assert.ok(isRecord(track), `tracks.${key}`);
    assert.equal(track['file'], file, `tracks.${key}.file`);
  }
  assert.equal(poster['file'], 'landing-route-poster.webp');
  const pinned = [poster, ...Object.values(tracks)];
  for (const entry of pinned) {
    assert.ok(isRecord(entry));
    const file = String(entry['file']);
    const bytes = readFileSync(resolve(dir, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry['sha256'], file);
    assert.equal(bytes.length, entry['size'], file);
    assert.equal(sums.get(`./${file}`), entry['sha256'], `${file} в MEDIA.sha256`);
  }
  // Every MEDIA.sha256 line matches its file: voice-over by the sources archive, the rest in Git
  // (renders stay outside Git).
  const archived = new Map(
    parseList(JSON.stringify(readJson('sources-manifest.json')['files'])).map((entry) => [
      `./film/assets/${String(entry['path'])}`,
      String(entry['sha256']),
    ]),
  );
  for (const [file, sum] of sums) {
    if (file.startsWith('./film/renders/')) continue;
    const actual =
      archived.get(file) ??
      createHash('sha256')
        .update(readFileSync(resolve(dir, file)))
        .digest('hex');
    assert.equal(actual, sum, file);
  }
  assert.equal(manifest['version'], sha256.slice(0, 12));
  assert.equal(manifest['url'], mediaUrl('landing-route.mp4', sha256));
  assert.equal(num(manifest, 'duration'), total);
  const cueBlocks = vttBlocks(read('landing-route.vtt'));
  assert.equal(num(manifest, 'captions'), cueBlocks.length);
  // Each cue lasts 1-7 s and does not overlap the next one.
  cueBlocks.forEach((lines, i) => {
    const [from, to] = (lines[1] ?? '').split(' --> ');
    const length = seconds(to ?? '') - seconds(from ?? '');
    assert.ok(length >= 1 && length <= 7, `реплика ${String(i + 1)}: ${String(length)} с`);
    const next = cueBlocks[i + 1];
    if (next) assert.ok(startOf(next) >= seconds(to ?? ''), `реплика ${String(i + 1)}: перекрытие`);
  });
  assert.equal(num(manifest, 'chapters'), vttBlocks(read('landing-route.chapters.vtt')).length);
});

await test('landing-route: chapters.vtt совпадает с chapters.json', () => {
  const blocks = vttBlocks(read('landing-route.chapters.vtt'));
  assert.equal(blocks.length, chapters.length);
  blocks.forEach((lines, i) => {
    assert.equal(lines[2], chapters[i]?.title);
    assert.equal(startOf(lines), chapters[i]?.start);
  });
});

await test('landing-route: в тексте, субтитрах и сценах нет CustomDev, команды развития и аудита', () => {
  const files = [
    'landing-route.vtt',
    'landing-route.chapters.vtt',
    'film/work/vo-input.md',
    ...['01', '02', '03', '04', '05'].map((n) => `film/work/scenes/${n}.js`),
  ];
  for (const file of files)
    assert.doesNotMatch(read(file), /custom\s?dev|команд[аеуыой]+\s+развития|аудит/iu, file);
});

// Длительность исчезновения выноски берём из W.call (film/kit/pagewin.js): выноска видна до until + эта длительность.
// Для любых двух соседних по `at` выносок сцены нужно prev.until + эта длительность <= next.at.
const fadeDuration = (): number => fadeDurationOf(read('film/kit/pagewin.js'));
const norm = (s: string): string => s.toLowerCase().replace(/ё/g, 'е');

interface RecordedCall {
  text: string;
  at: number | undefined;
  until: number | undefined;
}

const strArray = (record: Record<string, unknown>, key: string, what: string): string[] => {
  const value = record[key];
  assert.ok(
    Array.isArray(value) && value.every((x) => typeof x === 'string'),
    `${what}: ${key} — массив строк`,
  );
  return value.filter((x): x is string => typeof x === 'string');
};
const numArray = (record: Record<string, unknown>, key: string, what: string): number[] => {
  const value = record[key];
  assert.ok(
    Array.isArray(value) && value.every((x) => typeof x === 'number'),
    `${what}: ${key} — массив чисел`,
  );
  return value.filter((x): x is number => typeof x === 'number');
};

// t(phrase, n) повторяет Kit.timeOf (film/kit/kit.js, строки 60-75).
const voiceClock = (
  id: string,
  what: string,
): ((phrase: string, occurrence?: number) => number) => {
  const align = readJson(`film/assets/vo/scene-${id}.alignment.json`);
  const voice = strArray(align, 'characters', what).join('');
  const starts = numArray(align, 'character_start_times_seconds', what);
  return (phrase: string, occurrence = 1): number => {
    let from = 0;
    let idx = -1;
    for (let i = 0; i < occurrence; i++) {
      idx = voice.indexOf(phrase, from);
      if (idx < 0) idx = norm(voice).indexOf(norm(phrase), from);
      assert.ok(
        idx >= 0,
        `${what}: фраза «${phrase}» (вхождение ${String(i + 1)}) не найдена в тексте озвучки`,
      );
      from = idx + 1;
    }
    const at = starts[idx];
    assert.equal(typeof at, 'number', `${what}: нет времени символа для фразы «${phrase}»`);
    return Number(at);
  };
};

// Прогон кода сцены с заглушками: W.call пишет выноски, остальное ничего не делает.
const recordCalls = (
  id: string,
  t: (phrase: string, occurrence?: number) => number,
  dur: number,
  rects: Record<string, unknown>,
): RecordedCall[] => {
  const calls: RecordedCall[] = [];
  const tlStub: Record<string, (...args: unknown[]) => unknown> = {
    to: () => tlStub,
    fromTo: () => tlStub,
    set: () => tlStub,
  };
  const W = new Proxy(
    {},
    {
      get: (_target: object, prop: string | symbol): unknown =>
        prop === 'call'
          ? (text: string, o: { at?: number; until?: number }): unknown => {
              calls.push({ text, at: o.at, until: o.until });
              return {};
            }
          : (): unknown => ({}),
    },
  );
  const People = {
    poster: (): { querySelector: () => { setAttribute: () => undefined } } => ({
      querySelector: () => ({ setAttribute: () => undefined }),
    }),
  };
  const PageWin = { R: rects, grow: (r: unknown): unknown => r, begin: (): unknown => W };
  vm.runInNewContext(read(`film/work/scenes/${id}.js`), {
    t,
    DUR: dur,
    L: {},
    S: {},
    tl: tlStub,
    People,
    PageWin,
    W,
  });
  return calls;
};

await test('landing-route: выноски сцены не видны одновременно', () => {
  const fade = fadeDuration();
  const rects = readJson('film/assets/page/rects.json')['rects'];
  assert.ok(isRecord(rects), 'rects.json: ожидался объект rects');
  const durationsByN = new Map(
    parseList(read('film/scenes.json')).map((s) => [num(s, 'n'), num(s, 'duration')] as const),
  );

  for (const n of [1, 2, 3, 4, 5]) {
    const id = String(n).padStart(2, '0');
    const what = `сцена ${id}`;
    const dur = durationsByN.get(n);
    assert.equal(typeof dur, 'number', `${what}: нет duration в scenes.json`);
    const calls = recordCalls(id, voiceClock(id, what), Number(dur), rects);

    // Заглушка не прошла пустой: в сцене есть выноски.
    assert.ok(
      calls.length >= 3,
      `${what}: ожидалось не меньше 3 выносок, записано ${String(calls.length)}`,
    );

    // Соседние по at выноски не видны одновременно.
    const placed: { text: string; at: number; until: number | undefined }[] = [];
    for (const c of calls) {
      assert.equal(typeof c.at, 'number', `${what}: выноска «${c.text}» без at`);
      placed.push({ text: c.text, at: Number(c.at), until: c.until });
    }
    placed.sort((a, b) => a.at - b.at);
    for (let i = 0; i + 1 < placed.length; i++) {
      const prev = placed[i];
      const next = placed[i + 1];
      assert.ok(prev && next);
      assert.equal(
        typeof prev.until,
        'number',
        `${what}: «${prev.text}» без until — такая выноска может быть только последней`,
      );
      assert.ok(
        Number(prev.until) + fade <= next.at + 1e-6,
        `сцена ${id}: «${prev.text}» гаснет с ${String(r3(Number(prev.until)))} до ${String(r3(Number(prev.until) + fade))} с, «${next.text}» появляется в ${String(r3(next.at))} с`,
      );
    }
  }
});

// Граница: защита от случайной правки; мёртвый код и вызов по вычисляемому имени (tl[k]) не ловятся.
// Случаи — на синтетическом W.call, не на тексте pagewin.js: правка длительности или ease в
// pagewin.js этот тест не роняет. Настоящий файл проверяет тест перекрытий выше.
const wCall = (fade: string): string =>
  `const W = {};\nW.call = (text, o2) => {\n  const e = el(text);\n  tl.fromTo(e, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, o2.at);\n  ${fade}\n  return e;\n};\n`;
const FADE =
  'if (o2.until != null) tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until);';
const FADE_CASES: readonly (readonly [what: string, line: string, want: number | RegExp])[] = [
  ['без изменений', FADE, 0.3],
  ['duration: 0.4', FADE.replace('duration: 0.3', 'duration: 0.4'), 0.4],
  [
    'два duration',
    FADE.replace('duration: 0.3', 'duration: 0.3, duration: 0.4'),
    /не одно свойство duration/u,
  ],
  ['spread', FADE.replace('duration: 0.3', 'duration: 0.3, ...{ duration: 0.4 }'), /spread/u],
  ['не литерал', FADE.replace('duration: 0.3', 'duration: 0.3 + 0.2'), /не числовой литерал/u],
  ['строчный комментарий', `// ${FADE}`, /не найдено/u],
  ['блочный комментарий', `/* ${FADE} */`, /не найдено/u],
  [
    'закомментированный дубль над строкой',
    `// if (o2.until != null) tl.to(e, { autoAlpha: 0, duration: 0.1 }, o2.until);\n${FADE}`,
    0.3,
  ],
  [
    'блок с двумя tl.to',
    'if (o2.until != null) { tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until); tl.to(e, { autoAlpha: 0, duration: 0.4 }, o2.until); }',
    /больше одного вызова \.to/u,
  ],
  [
    'блок с одним tl.to',
    'if (o2.until != null) { tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until); }',
    0.3,
  ],
  [
    'без условия',
    'tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until);',
    /не найдено/u,
  ],
  [
    'строковый ключ duration',
    FADE.replace('duration: 0.3', 'duration: 0.3, "duration": 0.4'),
    /не только свойства вида имя: значение/u,
  ],
  [
    'вычисляемый ключ duration',
    FADE.replace('duration: 0.3', 'duration: 0.3, ["duration"]: 0.4'),
    /не только свойства вида имя: значение/u,
  ],
  [
    'геттер duration',
    FADE.replace('duration: 0.3', 'duration: 0.3, get duration() { return 0.4; }'),
    /не только свойства вида имя: значение/u,
  ],
  [
    'второй tl.to с переносом строки',
    'if (o2.until != null) { tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until); tl\n      .to(e, { autoAlpha: 0, duration: 0.4 }, o2.until); }',
    /больше одного вызова \.to/u,
  ],
  [
    "второй tl['to']",
    'if (o2.until != null) { tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until); tl["to"](e, { autoAlpha: 0, duration: 0.4 }, o2.until); }',
    /больше одного вызова \.to/u,
  ],
  [
    'false && в then-ветке',
    'if (o2.until != null) false && tl.to(e, { autoAlpha: 0, duration: 0.3 }, o2.until);',
    /не найдено/u,
  ],
  [
    'if (false) внутри then-ветки',
    'if (o2.until != null) { if (false) tl.to(e, { autoAlpha: 0, duration: 0.3 }, o2.until); }',
    /не найдено/u,
  ],
  ['if (false) вокруг строки', `if (false) { ${FADE} }`, /не найдено/u],
  ['внутри вложенной функции', `const later = () => { ${FADE} };`, /не найдено/u],
  [
    'else-ветка',
    'if (o2.until != null) {} else tl.to(e, { autoAlpha: 0, duration: 0.3 }, o2.until);',
    /не найдено/u,
  ],
  [
    'второй (tl).to',
    'if (o2.until != null) { tl.to(e, { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, o2.until); (tl).to(e, { autoAlpha: 0, duration: 0.8 }, o2.until); }',
    /больше одного вызова \.to/u,
  ],
  [
    'цепочка tl.fromTo(…).to(…) перед строкой',
    `tl.fromTo(e, {}, {}, o2.at).to(e, { autoAlpha: 0, duration: 0.8 }, o2.until);\n  ${FADE}`,
    /больше одного вызова \.to/u,
  ],
  [
    'псевдоним t = tl перед строкой',
    `const t = tl;\n  t.to(e, { autoAlpha: 0, duration: 0.8 }, o2.until);\n  ${FADE}`,
    /больше одного вызова \.to/u,
  ],
  [
    'tl.to.call перед строкой',
    `tl.to.call(tl, e, { autoAlpha: 0, duration: 0.8 }, o2.until);\n  ${FADE}`,
    /больше одного вызова \.to/u,
  ],
  [
    'только псевдоним',
    'const t = tl;\n  if (o2.until != null) t.to(e, { autoAlpha: 0, duration: 0.3 }, o2.until);',
    /не найдено/u,
  ],
  ['delay', FADE.replace('duration: 0.3', 'duration: 0.3, delay: 1'), /лишние свойства: delay/u],
  ['короче: duration 0.25', FADE.replace('duration: 0.3', 'duration: 0.25'), 0.25],
  ['без ease', 'if (o2.until != null) tl.to(e, { autoAlpha: 0, duration: 0.3 }, o2.until);', 0.3],
];
await test('landing-route: длительность исчезновения читается только из действующего кода W.call', () => {
  for (const [what, line, want] of FADE_CASES) {
    if (typeof want === 'number') assert.equal(fadeDurationOf(wCall(line)), want, what);
    else assert.throws(() => fadeDurationOf(wCall(line)), want, what);
  }
});
