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

await test('voice-landing regenerates chapters from updated scene durations', async () => {
  const ws = await workspace();
  await writeLandingFilm(ws, 'landing-team-long', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.' },
  ]);
  const film = join(ws.video, 'landing-team-long/film');
  await mkdir(join(film, 'compositions'), { recursive: true });
  await mkdir(join(film, 'tools'), { recursive: true });
  const scene = (n: string): string =>
    `<div data-composition-id="scene-${n}" data-duration="1"></div>\n` +
    `<script>const S = Kit.scene("${n}"), DUR = 1;</script>\n`;
  await Promise.all([
    writeFile(join(film, 'compositions/scene-01.html'), scene('01')),
    writeFile(join(film, 'compositions/scene-02.html'), scene('02')),
    cp(
      join(import.meta.dirname, '../video/landing-team-long/film/tools/make-chapters.mjs'),
      join(film, 'tools/make-chapters.mjs'),
    ),
  ]);
  await writeFile(
    join(ws.video, 'landing-team-long/landing-team-long.chapters.json'),
    JSON.stringify([
      { n: 1, start: 0 },
      { n: 2, start: 1 },
    ]),
  );
  await writeFile(join(ws.bin, 'ffprobe'), "#!/bin/sh\nprintf '2.5\\n'\n", { mode: 0o755 });

  const result = runScript(ws, 'voice-landing.mjs', ['--only=landing-team-long']);
  assert.equal(result.status, 0, outputOf(result));
  const chapters: unknown = JSON.parse(
    await readFile(join(ws.video, 'landing-team-long/landing-team-long.chapters.json'), 'utf8'),
  );
  const scenes: unknown = JSON.parse(await readFile(join(film, 'scenes.json'), 'utf8'));
  assert.ok(Array.isArray(chapters));
  assert.ok(Array.isArray(scenes));
  const chapterTwo: unknown = chapters[1];
  const firstScene: unknown = scenes[0];
  assert.ok(chapterTwo !== null && typeof chapterTwo === 'object' && 'start' in chapterTwo);
  assert.ok(firstScene !== null && typeof firstScene === 'object' && 'duration' in firstScene);
  assert.equal(typeof chapterTwo.start, 'number');
  assert.equal(typeof firstScene.duration, 'number');
  assert.equal(chapterTwo.start, firstScene.duration);
});
