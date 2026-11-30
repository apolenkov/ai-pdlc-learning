import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

import ts from 'typescript';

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

// Chapters follow the order of the public home page (TASK-923).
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
  // Every MEDIA.sha256 line that names a file kept in Git matches it (renders stay outside Git).
  for (const [file, sum] of sums) {
    if (file.startsWith('./film/renders/')) continue;
    assert.equal(
      createHash('sha256')
        .update(readFileSync(resolve(dir, file)))
        .digest('hex'),
      sum,
      file,
    );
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
const spaced = (text: string): string => text.replace(/\s+/gu, '');
const walkNodes = (node: ts.Node, visit: (node: ts.Node) => void): void => {
  visit(node);
  ts.forEachChild(node, (child) => walkNodes(child, visit));
};

// then-ветка исчезновения: tl.to(e, { … }, o2.until). Возвращаем объектный литерал параметров.
const fadeCall = (stmt: ts.Node): ts.ObjectLiteralExpression | undefined => {
  if (!ts.isExpressionStatement(stmt) || !ts.isCallExpression(stmt.expression)) return undefined;
  const call = stmt.expression;
  if (call.expression.getText() !== 'tl.to' || call.arguments.length !== 3) return undefined;
  const target = call.arguments[0];
  const at = call.arguments[2];
  if (target === undefined || target.getText() !== 'e') return undefined;
  if (at === undefined || at.getText() !== 'o2.until') return undefined;
  const vars = call.arguments[1];
  return vars !== undefined && ts.isObjectLiteralExpression(vars) ? vars : undefined;
};

// Исчезновение выноски: if (o2.until != null) tl.to(e, { … }, o2.until).
const fadeIf = (node: ts.Node): ts.ObjectLiteralExpression | undefined =>
  ts.isIfStatement(node) && spaced(node.expression.getText()) === 'o2.until!=null'
    ? fadeCall(node.thenStatement)
    : undefined;

const durationOf = (vars: ts.ObjectLiteralExpression): ts.NumericLiteral | undefined => {
  const prop = vars.properties.find(
    (p): p is ts.PropertyAssignment =>
      ts.isPropertyAssignment(p) && p.name.getText() === 'duration',
  );
  return prop !== undefined && ts.isNumericLiteral(prop.initializer) ? prop.initializer : undefined;
};

// Тело функции из единственного в файле присваивания W.call = … .
const wCallBody = (root: ts.Node): ts.Node => {
  const assigns: ts.BinaryExpression[] = [];
  walkNodes(root, (node) => {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.getText() === 'W.call'
    )
      assigns.push(node);
  });
  assert.equal(assigns.length, 1, 'pagewin.js: ожидалось ровно одно присваивание W.call');
  const right = assigns[0]?.right;
  const body =
    right !== undefined && (ts.isArrowFunction(right) || ts.isFunctionExpression(right))
      ? right.body
      : undefined;
  assert.ok(body !== undefined, 'pagewin.js: W.call присваивается не функция');
  return body;
};

const fadeDuration = (): number => {
  const src = ts.createSourceFile(
    'pagewin.js',
    read('film/kit/pagewin.js'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const fades: ts.ObjectLiteralExpression[] = [];
  walkNodes(wCallBody(src), (node) => {
    const vars = fadeIf(node);
    if (vars !== undefined) fades.push(vars);
  });
  assert.ok(fades.length > 0, 'pagewin.js: в W.call не найдено исчезновение выноски по until');
  assert.equal(fades.length, 1, 'pagewin.js: в W.call больше одного исчезновения выноски по until');
  const [vars] = fades;
  assert.ok(vars !== undefined, 'pagewin.js: в W.call не найдено исчезновение выноски по until');
  const duration = durationOf(vars);
  assert.ok(
    duration !== undefined,
    'pagewin.js: duration исчезновения в W.call — не числовой литерал',
  );
  return Number(duration.text);
};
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
