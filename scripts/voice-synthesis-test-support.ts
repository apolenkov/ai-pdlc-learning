import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import {
  access,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { materializeShared } from './video-captions-generators.test/shared-films.ts';

const ROOT = resolve(import.meta.dirname, '..');
const TEMP_DIRS: string[] = [];

// Не хук after: при await test(...) на верхнем уровне он срабатывает раньше следующих тестов.
process.once('exit', () => {
  for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

export interface Workspace {
  readonly root: string;
  readonly video: string;
  readonly bin: string;
  readonly marker: string;
}

interface RunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

type SceneState = 'same' | 'different' | 'missing';

interface FilmBlock {
  readonly id: string;
  readonly text: string;
  readonly v3?: boolean;
  readonly raw?: boolean;
  readonly scene?: SceneState;
}

const shellQuote = (value: string): string => `'${value.replace(/'/g, "'\\''")}'`;

const writeStub = async (ws: Workspace, name: string): Promise<void> => {
  const script = `#!/bin/sh\nprintf '%s\\n' ${shellQuote(name)} >> ${shellQuote(ws.marker)}\nexit 1\n`;
  await writeFile(join(ws.bin, name), script, { mode: 0o755 });
};

export const workspace = async (): Promise<Workspace> => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'voice-synthesis-')));
  TEMP_DIRS.push(root);
  const video = join(root, 'video');
  const bin = join(root, 'bin');
  await mkdir(video, { recursive: true });
  await mkdir(bin, { recursive: true });
  await Promise.all(
    ['voice-landing.mjs', 'voice-intent.mjs', 'sources-restored.mjs', 'synthesis-guard.mjs'].map(
      (file) => cp(join(ROOT, 'video', file), join(video, file)),
    ),
  );
  await mkdir(join(video, '_shared/tools'), { recursive: true });
  await Promise.all(
    ['voice.mjs', 'vo-normalize.mjs', 'vo-gaps.mjs', 'json2js.mjs'].map((file) =>
      cp(join(ROOT, 'video/_shared/tools', file), join(video, '_shared/tools', file)),
    ),
  );
  // Каталог целиком: у voice.mjs блока i1 могут быть свои относительные импорты.
  await mkdir(join(video, 'block-i1/film'), { recursive: true });
  await cp(join(ROOT, 'video/block-i1/film/tools'), join(video, 'block-i1/film/tools'), {
    recursive: true,
    dereference: true,
  });
  // Общие инструменты ролика (voice.mjs, terms.json и др.) лежат в video/_shared и не в Git.
  await materializeShared('block-i1', join(video, 'block-i1/film'));
  await symlink(process.execPath, join(bin, 'node'));
  const ws: Workspace = { root, video, bin, marker: join(root, 'marker.txt') };
  await writeStub(ws, 'elevenlabs-key');
  await writeStub(ws, 'curl');
  return ws;
};

export const text = (value: string | Buffer | null): string =>
  typeof value === 'string' ? value : (value?.toString('utf8') ?? '');

export const runScript = (ws: Workspace, script: string, args: string[]): RunResult => {
  const result = spawnSync(join(ws.bin, 'node'), [join(ws.video, script), ...args], {
    cwd: ws.video,
    encoding: 'utf8',
    env: { PATH: ws.bin },
    timeout: 30_000,
  });
  return {
    status: result.status,
    stdout: text(result.stdout),
    stderr: `${text(result.stderr)}${result.error ? `\n${result.error.message}` : ''}`,
  };
};

export const outputOf = (result: RunResult): string => `${result.stdout}\n${result.stderr}`;

export const marks = async (ws: Workspace): Promise<string[]> => {
  try {
    return (await readFile(ws.marker, 'utf8')).split('\n').filter((line) => line !== '');
  } catch {
    return [];
  }
};

export const fileExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

export const snapshot = async (dir: string): Promise<Record<string, string>> => {
  const files: Record<string, string> = {};
  const walk = async (current: string): Promise<void> => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      files[relative(dir, full)] = (await readFile(full)).toString('base64');
    }
  };
  await walk(dir);
  return files;
};

const assertRefused = (result: RunResult, ...needles: string[]): void => {
  assert.equal(result.status, 1);
  for (const needle of needles) {
    assert.ok(result.stderr.includes(needle), `нет «${needle}» в stderr:\n${result.stderr}`);
  }
};

// Запуск прошёл проверку и дошёл до сборки: первый инструмент, которого нет в PATH, — ffprobe.
export const assertBuilds = (result: RunResult): void => {
  const output = outputOf(result);
  assert.ok(!output.includes('--synthesize'), output);
  assert.ok(!output.includes('--overwrite-scenes'), output);
  assert.match(output, /ffprobe/);
};

export const assertStubbed = async (ws: Workspace): Promise<void> => {
  const stubMarks = await marks(ws);
  assert.ok(stubMarks.length > 0, 'заглушка elevenlabs-key не вызвана');
  assert.ok(stubMarks.every((mark) => mark === 'elevenlabs-key'));
};

export const assertRefusedWithoutWrites = async (
  ws: Workspace,
  result: RunResult,
  before: Record<string, string>,
  ...needles: string[]
): Promise<void> => {
  assertRefused(result, ...needles);
  assert.deepEqual(await marks(ws), []);
  assert.deepEqual(await snapshot(ws.video), before);
};

const alignment = (value: string) => ({
  characters: [...value],
  character_start_times_seconds: [...value].map((_, index) => index * 0.01),
  character_end_times_seconds: [...value].map((_, index) => (index + 1) * 0.01),
});

const writeV3 = async (dir: string, block: FilmBlock): Promise<void> => {
  await writeFile(join(dir, `block-${block.id}.mp3`), Buffer.from(`audio ${block.id}`));
  await writeFile(
    join(dir, `block-${block.id}.alignment.json`),
    JSON.stringify(alignment(block.text)),
  );
};

const writeRaw = async (dir: string, block: FilmBlock): Promise<void> => {
  await writeFile(join(dir, `block-${block.id}.mp3`), Buffer.from(`raw ${block.id}`));
  await writeFile(
    join(dir, `block-${block.id}.alignment.json`),
    JSON.stringify(alignment(block.text)),
  );
};

const writeScene = async (dir: string, name: string, block: FilmBlock): Promise<void> => {
  const state = block.scene ?? 'same';
  if (state === 'missing') return;
  const different = state === 'different';
  const sceneText = different ? `${block.text} другое` : block.text;
  await writeFile(
    join(dir, `${name}.mp3`),
    Buffer.from(`${different ? 'revoiced' : 'audio'} ${block.id}`),
  );
  // Отступы другие, а JSON тот же: проверка сравнивает после JSON.parse + JSON.stringify.
  await writeFile(
    join(dir, `${name}.alignment.json`),
    JSON.stringify(alignment(sceneText), null, 2),
  );
};

const speechText = (blocks: FilmBlock[]): string =>
  `${blocks.map((block) => `**${block.id}. Блок ${block.id}** ${block.text}`).join('\n\n')}\n`;

const storyboardText = (blocks: FilmBlock[]): string =>
  `# Раскадровка\n\n${blocks
    .map((block) => `**${block.id}. Блок ${block.id}**\n${block.text}`)
    .join('\n\n')}\n`;

export const writeLandingFilm = async (
  ws: Workspace,
  name: string,
  blocks: FilmBlock[],
): Promise<void> => {
  const film = join(ws.video, name, 'film');
  const v3 = join(film, 'assets/vo-v3');
  const vo = join(film, 'assets/vo');
  await mkdir(join(film, 'work'), { recursive: true });
  await mkdir(v3, { recursive: true });
  await mkdir(vo, { recursive: true });
  await writeFile(join(film, 'work/vo-input.md'), speechText(blocks));
  await writeFile(
    join(film, 'scenes.json'),
    JSON.stringify(
      blocks.map((block) => ({ n: block.id, duration: 1 })),
      null,
      2,
    ),
  );
  for (const block of blocks) {
    if (block.v3 !== false) await writeV3(v3, block);
    await writeScene(vo, `scene-${block.id.padStart(2, '0')}`, block);
  }
};

export const writeIntentFilm = async (
  ws: Workspace,
  film: string,
  blocks: FilmBlock[],
): Promise<void> => {
  const base = join(ws.video, `block-${film}`);
  const dir = join(base, 'film');
  const v3 = join(dir, 'assets/vo-v3');
  const raw = join(v3, 'raw');
  const vo = join(dir, 'assets/vo');
  await mkdir(raw, { recursive: true });
  await mkdir(vo, { recursive: true });
  await writeFile(join(base, 'storyboard.md'), storyboardText(blocks));
  await writeFile(
    join(dir, 'scenes.json'),
    JSON.stringify(
      blocks.map((block) => ({ n: block.id, duration: 1 })),
      null,
      2,
    ),
  );
  for (const block of blocks) {
    if (block.v3 !== false) await writeV3(v3, block);
    if (block.raw !== false) await writeRaw(raw, block);
    await writeScene(vo, `scene-${block.id}`, block);
  }
};

export const writeManifest = async (ws: Workspace, film: string, path: string): Promise<void> => {
  await writeFile(
    join(ws.video, film, 'sources-manifest.json'),
    JSON.stringify({ files: [{ path }] }),
  );
};
