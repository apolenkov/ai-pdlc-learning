import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';

import {
  assertBuilds,
  assertRefusedWithoutWrites,
  assertStubbed,
  fileExists,
  marks,
  outputOf,
  runScript,
  snapshot,
  workspace,
  writeIntentFilm,
  writeManifest,
  type Workspace,
} from './voice-synthesis-test-support.ts';

// build-vo ролика i1 раскладывает ровно блоки 0–5.
const sixBlocks = (change: { scene?: 'different' | 'missing' } = {}) =>
  ['0', '1', '2', '3', '4', '5'].map((id) => ({ id, text: `Блок номер ${id}.`, ...change }));

const assertNoVoiceRunFiles = async (ws: Workspace): Promise<void> => {
  assert.equal(await fileExists(join(ws.video, 'block-i1/film/work/vo-input.md')), false);
  assert.equal(await fileExists(join(ws.video, 'block-i1/film/work/voice-run.log')), false);
};

await test('voice-intent refuses a missing block without --synthesize and writes nothing', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, raw: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1']);
  await assertRefusedWithoutWrites(ws, result, before, 'i1', '--synthesize');
  assert.match(outputOf(result), /блоки\s+2\b/);
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent refuses a changed scene without --overwrite-scenes', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1']);
  await assertRefusedWithoutWrites(ws, result, before, 'i1', '--overwrite-scenes');
  assert.match(outputOf(result), /сцены\s+2\b/);
  assert.ok(!outputOf(result).includes('--synthesize'));
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent does not overwrite a changed scene with --synthesize', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, '--overwrite-scenes');
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent allows a changed scene with --overwrite-scenes', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', sixBlocks({ scene: 'different' }));
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--overwrite-scenes']);
  assertBuilds(result);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-intent reports missing blocks and changed scenes in one refusal', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, raw: false, scene: 'missing' },
    { id: '3', text: 'Третий блок.', scene: 'different' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1']);
  await assertRefusedWithoutWrites(ws, result, before, 'i1', '--synthesize', '--overwrite-scenes');
  assert.match(outputOf(result), /блоки\s+2\b/);
  assert.match(outputOf(result), /сцены\s+3\b/);
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent reports every selected film in one refusal', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.', v3: false, raw: false, scene: 'missing' },
  ]);
  await writeIntentFilm(ws, 'i2', [
    { id: '1', text: 'Первый блок.', v3: false, raw: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1,i2']);
  await assertRefusedWithoutWrites(
    ws,
    result,
    before,
    'i1: блоки 1',
    'i2: блоки 1',
    '--synthesize',
  );
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent skips preflight when everything is on disk', async () => {
  const check = async (extra: string[]): Promise<void> => {
    const ws = await workspace();
    await writeIntentFilm(ws, 'i1', sixBlocks());
    const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', ...extra]);
    assertBuilds(result);
    assert.deepEqual(await marks(ws), []);
    assert.ok(!outputOf(result).includes('прокси недоступен'));
  };
  await check([]);
  // --synthesize при готовых блоках тоже не повод вызывать preflight.
  await check(['--synthesize']);
});

await test('voice-intent reaches the synthesis stub with --synthesize', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
  ]);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--synthesize']);
  assert.equal(result.status, 2);
  await assertStubbed(ws);
});

await test('voice-intent reaches the synthesis stub with --force', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', scene: 'different' },
  ]);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--force']);
  assert.equal(result.status, 2);
  await assertStubbed(ws);
});

await test('voice-intent refuses a block available from the raw take without --synthesize', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', v3: false, scene: 'missing' },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1']);
  await assertRefusedWithoutWrites(ws, result, before, 'i1', '--synthesize');
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent refuses a missing raw take with an existing scene even with --synthesize', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.' },
    { id: '2', text: 'Второй блок.', raw: false },
  ]);
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, 'i1', '--overwrite-scenes');
  assert.match(outputOf(result), /сцены\s+2\b/);
  await assertNoVoiceRunFiles(ws);
});

await test('voice-intent treats an absent scene as no mismatch', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', sixBlocks({ scene: 'missing' }));
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1']);
  assertBuilds(result);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-intent --dry prints the plan without voice-over files', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.', v3: false, raw: false, scene: 'missing' },
    { id: '2', text: 'Второй блок.', v3: false, raw: false, scene: 'missing' },
  ]);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--dry']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /voice-intent --dry/);
  assert.match(result.stdout, /i1: блоков 2/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-intent --dry prints the plan with a changed scene', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [
    { id: '1', text: 'Первый блок.', scene: 'different' },
    { id: '2', text: 'Второй блок.' },
  ]);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--dry']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /i1: блоков 2/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-intent --help needs no voice-over', async () => {
  const ws = await workspace();
  const help = runScript(ws, 'voice-intent.mjs', ['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--synthesize/);
  assert.match(help.stdout, /--overwrite-scenes/);
  assert.deepEqual(await marks(ws), []);
});

await test('voice-intent checks restored sources first, --synthesize does not skip it', async () => {
  const ws = await workspace();
  await writeIntentFilm(ws, 'i1', [{ id: '1', text: 'Первый блок.', v3: false, raw: false }]);
  await writeManifest(ws, 'block-i1', 'vo-v3/block-1.mp3');
  const before = await snapshot(ws.video);
  const result = runScript(ws, 'voice-intent.mjs', ['--only=i1', '--synthesize']);
  await assertRefusedWithoutWrites(ws, result, before, 'video:fetch-sources');
});
