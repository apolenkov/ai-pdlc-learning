import assert from 'node:assert/strict';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';

import {
  assertBuilds,
  assertRefusedWithoutWrites,
  assertStubbed,
  marks,
  outputOf,
  runScript,
  snapshot,
  workspace,
  writeLandingFilm,
  writeManifest,
} from './voice-synthesis-test-support.ts';

await test('voice-landing refuses a missing block without --synthesize and changes nothing', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route']);
  await assertRefusedWithoutWrites(ws, result, before, 'landing-route', '--synthesize');
  assert.match(outputOf(result), /блоки\s+2\b/);
});

await test('voice-landing refuses a changed scene without --overwrite-scenes', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route']);
  await assertRefusedWithoutWrites(ws, result, before, 'landing-route', '--overwrite-scenes');
  assert.match(outputOf(result), /сцены\s+2\b/);
  assert.ok(!outputOf(result).includes('--synthesize'));
});

await test('voice-landing does not overwrite a changed scene with --synthesize', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, '--overwrite-scenes');
});

await test('voice-landing allows a changed scene with --overwrite-scenes', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.', scene: 'different' },
    { id: '2', text: 'Второй блок.' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--overwrite-scenes']);
  assertBuilds(result);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-landing reports missing blocks and changed scenes in one refusal', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
    { id: '3', text: 'Третий блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route']);
  await assertRefusedWithoutWrites(
    ws,
    result,
    before,
    'landing-route',
    '--synthesize',
    '--overwrite-scenes',
  );
  assert.match(outputOf(result), /блоки\s+2\b/);
  assert.match(outputOf(result), /сцены\s+3\b/);
});

await test('voice-landing reports every selected film in one refusal', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.', v3: false, scene: 'missing' },
  ]);
  await writeLandingFilm(ws, 'landing-overview', [
    { id: '1', text: 'Первый блок.', v3: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route,landing-overview']);
  await assertRefusedWithoutWrites(
    ws,
    result,
    before,
    'landing-route: блоки 1',
    'landing-overview: блоки 1',
    '--synthesize',
  );
});

await test('voice-landing skips preflight when everything is on disk', async () => {
  const check = async (extra: string[]): Promise<void> => {
    const ws = await workspace();
    await writeLandingFilm(ws, 'landing-route', [
      { id: '1', text: 'Первый блок.' },
      { id: '2', text: 'Второй блок.' },
    ]);
    const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', ...extra]);
    assertBuilds(result);
    assert.deepEqual(await marks(ws), []);
    assert.ok(!outputOf(result).includes('прокси недоступен'));
  };
  await check([]);
  // --synthesize при готовых блоках тоже не повод вызывать preflight.
  await check(['--synthesize']);
});

await test('voice-landing reaches the synthesis stub with --synthesize', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--synthesize']);
  assert.equal(result.status, 2);
  await assertStubbed(ws);
});

await test('voice-landing reaches the synthesis stub with --force', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--force']);
  assert.equal(result.status, 2);
  await assertStubbed(ws);
});

await test('voice-landing refuses a block that could be copied for free', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-overview', [{ id: '3', text: 'Общий текст.' }]);
  await writeLandingFilm(ws, 'landing-before-after', [
    { id: '4', text: 'Общий текст.', v3: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-before-after']);
  await assertRefusedWithoutWrites(ws, result, before, 'landing-before-after', '--synthesize');
});

await test('voice-landing refuses a recreated block with a changed scene even with --synthesize', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, '--overwrite-scenes');
});

await test('voice-landing treats an absent scene as no mismatch', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.', scene: 'missing' },
    { id: '2', text: 'Второй блок.', scene: 'missing' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route']);
  assertBuilds(result);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-landing --dry prints the plan without voice-over files', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.', v3: false, scene: 'missing' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--dry']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /voice-landing --dry/);
  assert.match(result.stdout, /landing-route: блоков 2/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-landing --dry prints the plan with a changed scene', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [
    { id: '1', text: 'Первый блок.', scene: 'different' },
    { id: '2', text: 'Второй блок.' },
  ]);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--dry']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /landing-route: блоков 2/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-landing --help and --selftest need no voice-over', async () => {
  const ws = await workspace();
  const help = runScript(ws, 'voice-landing.mjs', ['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--synthesize/);
  assert.match(help.stdout, /--overwrite-scenes/);
  assert.deepEqual(await marks(ws), []);

  await writeLandingFilm(ws, 'landing-overview', [
    { id: '1', text: 'Первый блок.', v3: false, scene: 'missing' },
    { id: '2', text: 'Здесь человек решает.', v3: false, scene: 'missing' },
  ]);
  const selftest = runScript(ws, 'voice-landing.mjs', ['--selftest']);
  assert.equal(selftest.status, 0);
  assert.match(selftest.stdout, /voice-landing: ok/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-landing checks restored sources first, --synthesize does not skip it', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-route', [{ id: '1', text: 'Первый блок.', v3: false }]);
  await writeManifest(ws, 'landing-route', 'vo-v3/block-1.mp3');
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-route', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, 'video:fetch-sources');
});

type LandingWorkspace = Awaited<ReturnType<typeof workspace>>;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isUnknownArray = (value: unknown): value is readonly unknown[] => Array.isArray(value);

const asArray = (value: unknown): readonly unknown[] => {
  if (!isUnknownArray(value)) {
    assert.fail('expected a JSON array');
  }
  return value;
};

const numberField = (value: unknown, key: string): number => {
  if (!isRecord(value)) {
    assert.fail(`expected an object with ${key}`);
  }
  const field = value[key];
  if (typeof field !== 'number') {
    assert.fail(`expected ${key} to be a number`);
  }
  return field;
};

const readJson = async (path: string): Promise<unknown> => {
  const value: unknown = JSON.parse(await readFile(path, 'utf8'));
  return value;
};

const readJsonArray = async (path: string): Promise<readonly unknown[]> =>
  asArray(await readJson(path));

const sceneHtml = (n: string): string =>
  `<div data-composition-id="scene-${n}" data-duration="1"></div>\n` +
  `<script>const S = Kit.scene("${n}"), DUR = 1;</script>\n`;

const writeSceneFiles = async (film: string): Promise<void> => {
  await Promise.all([
    writeFile(join(film, 'compositions/scene-01.html'), sceneHtml('01')),
    writeFile(join(film, 'compositions/scene-02.html'), sceneHtml('02')),
  ]);
};

const copyTool = async (film: string, name: string): Promise<void> => {
  const source = join(import.meta.dirname, '../video/landing-team-long/film/tools', name);
  await cp(source, join(film, 'tools', name));
};

const installFilmTools = async (film: string): Promise<void> => {
  await Promise.all([copyTool(film, 'make-chapters.mjs'), copyTool(film, 'make-vtt.mjs')]);
};

const isErrnoException = (error: unknown): error is NodeJS.ErrnoException =>
  error instanceof Error && 'code' in error;

const copyIfPresent = async (source: string, target: string): Promise<void> => {
  try {
    await cp(source, target);
  } catch (error: unknown) {
    if (isErrnoException(error) && error.code === 'ENOENT') {
      return;
    }
    throw error instanceof Error ? error : new Error(String(error));
  }
};

const installTerms = async (film: string, video: string): Promise<void> => {
  const sourceFilm = join(import.meta.dirname, '../video/landing-team-long/film');
  const sourceCourse = join(import.meta.dirname, '../video/landing-team-long');
  const sources = [
    join(sourceFilm, 'terms.json'),
    join(sourceFilm, 'tools/terms.json'),
    join(sourceCourse, 'terms.json'),
    join(import.meta.dirname, '../video/_shared/terms/landing-team-long.json'),
    join(import.meta.dirname, '../video/terms.json'),
  ];
  const targets = [
    join(film, 'terms.json'),
    join(film, 'tools/terms.json'),
    join(video, 'landing-team-long/terms.json'),
    join(video, 'terms.json'),
  ];
  await Promise.all(
    sources.flatMap((source) => targets.map((target) => copyIfPresent(source, target))),
  );
};

const staleVtt =
  'WEBVTT\n\n' +
  '00:00:00.000 --> 00:00:01.000\nПервый блок.\n\n' +
  '00:00:01.000 --> 00:00:02.000\nВторой блок.\n';

const prepareRegenerationFixture = async (
  ws: LandingWorkspace,
): Promise<{ film: string; vtt: string }> => {
  await writeLandingFilm(ws, 'landing-team-long', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.' },
  ]);
  const film = join(ws.video, 'landing-team-long/film');
  await mkdir(join(film, 'compositions'), { recursive: true });
  await mkdir(join(film, 'tools'), { recursive: true });
  await Promise.all([writeSceneFiles(film), installFilmTools(film), installTerms(film, ws.video)]);
  const vtt = join(ws.video, 'landing-team-long/landing-team-long.vtt');
  await writeFile(vtt, staleVtt);
  await writeFile(
    join(ws.video, 'landing-team-long/landing-team-long.chapters.json'),
    JSON.stringify([
      { n: 1, start: 0 },
      { n: 2, start: 1 },
    ]),
  );
  await writeFile(join(ws.bin, 'ffprobe'), "#!/bin/sh\nprintf '2.5\\n'\n", { mode: 0o755 });
  return { film, vtt };
};

const clockSeconds = (clock: string): number => {
  const [hours = '', minutes = '', seconds = ''] = clock.split(':');
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
};

const cueStarts = (vtt: string): number[] =>
  [...vtt.matchAll(/^(\d{2}:\d{2}:\d{2}\.\d{3}) -->/gm)].map((match) => {
    const timestamp = match.at(1);
    if (timestamp === undefined) {
      assert.fail('VTT cue is missing a start timestamp');
    }
    return clockSeconds(timestamp);
  });

const firstSceneDuration = async (scenesPath: string): Promise<number> => {
  const scenes = await readJsonArray(scenesPath);
  const scene = scenes.at(0);
  if (scene === undefined) {
    assert.fail('missing first scene');
  }
  return numberField(scene, 'duration');
};

const secondChapterStart = async (chaptersPath: string): Promise<number> => {
  const chapters = await readJsonArray(chaptersPath);
  const chapter = chapters.at(1);
  if (chapter === undefined) {
    assert.fail('missing second chapter');
  }
  return numberField(chapter, 'start');
};

await test('voice-landing regenerates VTT and chapters from updated scene durations', async () => {
  const ws = await workspace();
  const { film, vtt } = await prepareRegenerationFixture(ws);

  const before = await readFile(vtt, 'utf8');
  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-team-long']);
  assert.equal(result.status, 0, outputOf(result));

  const after = await readFile(vtt, 'utf8');
  assert.notEqual(after, before);

  const secondCue = cueStarts(after).at(1);
  if (secondCue === undefined) {
    assert.fail('regenerated VTT has no second cue');
  }
  const sceneDuration = await firstSceneDuration(join(film, 'scenes.json'));
  const chapterStart = await secondChapterStart(
    join(ws.video, 'landing-team-long/landing-team-long.chapters.json'),
  );
  assert.equal(secondCue, sceneDuration);
  assert.equal(secondCue, chapterStart);
});
