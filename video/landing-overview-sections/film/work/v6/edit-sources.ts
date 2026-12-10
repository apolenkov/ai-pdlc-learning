#!/usr/bin/env node
/** Rebuild the public v6 landing-film source edits from a fresh v5b source directory. */

import { execFileSync } from 'node:child_process';
import { chmod, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import {
  arrayFloatKinds,
  PythonFloat,
  pythonJson,
  pythonPrettyJson,
  sceneFloatPaths,
} from './edit-sources-json.ts';

const CUT_A = 6.8;
const CUT_B = 11.7;
const CUT = Math.round((CUT_B - CUT_A) * 1000) / 1000;
const CROSSFADE = 0.01;
const Y0 = 2520;
const Y1 = 3229;
const DY = Y1 - Y0;
const PAGE_WIDTH = 3328;
const PAGE_HEIGHT = 8220;
// Keep the original Pillow JPEG tables and subsampling so the crop stays byte-compatible.
const CROP_PAGE = `from pathlib import Path
import sys
from PIL import Image, JpegImagePlugin
path = Path(sys.argv[1])
target = Path(sys.argv[2])
image = Image.open(path)
assert image.size == (${PAGE_WIDTH}, ${PAGE_HEIGHT}), image.size
top = image.crop((0, 0, ${PAGE_WIDTH}, ${Y0 * 2}))
bottom = image.crop((0, ${Y1 * 2}, ${PAGE_WIDTH}, ${PAGE_HEIGHT}))
output = Image.new("RGB", (${PAGE_WIDTH}, ${PAGE_HEIGHT - DY * 2}))
output.paste(top, (0, 0))
output.paste(bottom, (0, ${Y0 * 2}))
output.save(target, qtables=image.quantization, subsampling=JpegImagePlugin.get_sampling(image), optimize=True)
`;

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

interface Scene extends Record<string, unknown> {
  n: number;
  duration: number;
  audioDuration?: number;
}

function usage(): never {
  console.log(
    'Usage: node --experimental-strip-types video/landing-overview-sections/film/work/v6/edit-sources.ts <v5b-film-dir>',
  );
  process.exit(0);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'number');
}

function parseAlignment(json: string): Alignment {
  const value: unknown = JSON.parse(json);
  if (
    !isRecord(value) ||
    !isStringArray(value.characters) ||
    !isNumberArray(value.character_start_times_seconds) ||
    !isNumberArray(value.character_end_times_seconds)
  ) {
    throw new Error('alignment JSON must contain character text and timing arrays');
  }
  assert(
    value.character_start_times_seconds.length >= value.characters.length &&
      value.character_end_times_seconds.length >= value.characters.length,
    'alignment timing arrays are shorter than the character array',
  );
  return {
    characters: value.characters,
    character_start_times_seconds: value.character_start_times_seconds,
    character_end_times_seconds: value.character_end_times_seconds,
  };
}

function isScene(value: unknown): value is Scene {
  return isRecord(value) && typeof value.n === 'number' && typeof value.duration === 'number';
}

function parseScenes(json: string): Scene[] {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || !value.every(isScene)) {
    throw new Error('scenes.json must contain scene numbers and durations');
  }
  return value;
}

function run(command: string, args: string[], capture = false): string {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
}

async function replaceFromTemp(temp: string, target: string): Promise<void> {
  const mode = (await stat(target)).mode & 0o777;
  await chmod(temp, mode);
  await rename(temp, target);
}

async function updatePage(film: string): Promise<void> {
  const imagePath = resolve(film, 'assets/page/page.jpg');
  const imageInfo = run(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=s=x:p=0',
      imagePath,
    ],
    true,
  ).trim();
  assert(imageInfo === `${PAGE_WIDTH}x${PAGE_HEIGHT}`, `unexpected page dimensions: ${imageInfo}`);
  const imageTemp = resolve(film, 'assets/page/page.new.jpg');
  run('python3', ['-c', CROP_PAGE, imagePath, imageTemp]);
  await replaceFromTemp(imageTemp, imagePath);

  const cssPath = resolve(film, 'kit/pagewin.css');
  const css = await readFile(cssPath, 'utf8');
  const pageHeight = (PAGE_HEIGHT - DY * 2) / 2;
  const updatedCss = css.replaceAll('height: 4110px', `height: ${pageHeight}px`);
  assert(
    updatedCss !== css && updatedCss.split(`height: ${pageHeight}px`).length - 1 === 2,
    'expected layer and image heights',
  );
  await writeFile(cssPath, updatedCss);

  const pageWindowPath = resolve(film, 'kit/pagewin.js');
  const pageWindow = await readFile(pageWindowPath, 'utf8');
  const updatedPageWindow = pageWindow
    .replace(/\n {4}env(?:TL|TR|BL|BR)?: \{[^}]*\},/gu, '')
    .replace('help: { x: 256, y: 3277,', `help: { x: 256, y: ${3277 - DY},`);
  const rectangleGroup = updatedPageWindow.match(/const R = \{.*?\n {2}\};/su)?.[0];
  assert(
    updatedPageWindow !== pageWindow && rectangleGroup && !rectangleGroup.includes('env'),
    'page rectangles were not fully updated',
  );
  await writeFile(pageWindowPath, updatedPageWindow);
}

async function updateSceneFiles(film: string): Promise<void> {
  const scene5Path = resolve(film, 'work/scenes/05.js');
  const scene5 = `// сцена 5 · Разделы страницы · камера проходит по секциям: намерение → анализ → справка
const { R } = PageWin;
const W = PageWin.begin(L, { cam: { Y: 969, s: 1.15 }, spot: R.enR });
const S1 = { Y: 1640, s: 1.1 }, S2 = { Y: 2043, s: 1.1 }, S5 = { Y: ${3247 - DY}, s: 1.1 };
W.moveCam(0, 1.0, S1);
W.hopSpot(R.intent, 0.05, 1.0);
const na = t("Намерение");
W.call("Намерение и план", { to: [1150, 1718], side: "center", cam: S1, at: na - 0.05, until: t("Анализ") - 0.25 });
const an = t("Анализ");
W.moveCam(an - 0.7, 0.7, S2);
W.hopSpot(R.analysis, an - 0.7, an);
W.call("Анализ", { to: [1150, 2160], side: "center", cam: S2, at: an, until: t("гайды") - 0.3 });
const hp = t("Внизу");
W.call("Гайды и курсы", { to: [1150, 2160], side: "center", cam: S2, at: t("гайды"), until: hp - 0.9 });
W.moveCam(hp - 0.7, 0.7, S5);
W.hopSpot(R.help, hp - 0.7, hp);
W.call("Справка", { to: [1150, ${3332 - DY}], side: "center", cam: S5, at: hp, until: t("всех") - 0.3 });
W.call("Для всех ролей", { to: [1150, ${3332 - DY}], side: "center", cam: S5, at: t("всех"), until: t("Где") - 0.2 });
W.call("В работе", { to: [1450, ${3856 - DY}], side: "center", cam: S5, notail: true, at: t("Где") + 0.1, until: DUR - 0.8 });
`;
  await writeFile(scene5Path, scene5);

  const scene6Path = resolve(film, 'work/scenes/06.js');
  const scene6 = await readFile(scene6Path, 'utf8');
  const updatedScene6 = scene6
    .replace('камера Y 3247', `камера Y ${3247 - DY}`)
    .replace('cam: { Y: 3247, s: 1.1 }', `cam: { Y: ${3247 - DY}, s: 1.1 }`);
  assert(
    updatedScene6 !== scene6 && updatedScene6.split(String(3247 - DY)).length - 1 === 2,
    'scene 6 camera was not fully updated',
  );
  await writeFile(scene6Path, updatedScene6);
}

interface VoiceFiles {
  voicePath: string;
  alignmentPath: string;
  originalAlignment: Buffer;
  v3VoicePath: string;
  v3AlignmentPath: string;
}

async function trimVoice(film: string): Promise<VoiceFiles> {
  const voiceDirectory = resolve(film, 'assets/vo');
  const voicePath = resolve(voiceDirectory, 'scene-05.mp3');
  const voiceTemp = resolve(voiceDirectory, 'scene-05.new.mp3');
  const originalVoice = await readFile(voicePath);
  const alignmentPath = resolve(voiceDirectory, 'scene-05.alignment.json');
  const originalAlignment = await readFile(alignmentPath);
  const v3Directory = resolve(film, 'assets/vo-v3');
  const v3VoicePath = resolve(v3Directory, 'block-5.mp3');
  const v3AlignmentPath = resolve(v3Directory, 'block-5.alignment.json');
  assert(
    (await readFile(v3VoicePath)).equals(originalVoice),
    'vo-v3 block 5 is not the v5b scene 5',
  );
  assert(
    (await readFile(v3AlignmentPath)).equals(originalAlignment),
    'vo-v3 alignment is not the v5b scene 5',
  );

  run('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    voicePath,
    '-filter_complex',
    `[0]atrim=0:${CUT_A},asetpts=N/SR/TB[a];[0]atrim=${CUT_B},asetpts=N/SR/TB[b];[a][b]acrossfade=d=${CROSSFADE}:c1=tri:c2=tri[o]`,
    '-map',
    '[o]',
    '-ac',
    '1',
    '-ar',
    '44100',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    voiceTemp,
  ]);
  await replaceFromTemp(voiceTemp, voicePath);
  return { voicePath, alignmentPath, originalAlignment, v3VoicePath, v3AlignmentPath };
}

async function editAlignment(files: VoiceFiles): Promise<string> {
  const originalJson = files.originalAlignment.toString('utf8');
  const alignment = parseAlignment(originalJson);
  const startKinds = arrayFloatKinds(originalJson, 'character_start_times_seconds');
  const endKinds = arrayFloatKinds(originalJson, 'character_end_times_seconds');
  assert(
    startKinds.length === alignment.character_start_times_seconds.length &&
      endKinds.length === alignment.character_end_times_seconds.length,
    'alignment number-kind metadata does not match parsed timing arrays',
  );
  const originalText = alignment.characters.join('');
  const cutStart = originalText.indexOf('«Среда');
  const cutEnd = originalText.indexOf('Внизу');
  assert(
    cutStart >= 0 &&
      cutEnd > cutStart &&
      originalText.slice(cutStart, cutEnd).endsWith('границы среды. '),
    'voice alignment section changed',
  );
  const keep = alignment.characters
    .map((_character, index) => index)
    .filter((index) => index < cutStart || index >= cutEnd);
  const shift = (time: number) =>
    time >= CUT_B ? Math.round((time - CUT - CROSSFADE) * 10000) / 10000 : time;
  const adjustedTimes = (values: number[], kinds: boolean[]) =>
    keep.map((index) => {
      const time = values[index];
      const isFloat = kinds[index];
      assert(time !== undefined && isFloat !== undefined, 'alignment timing index is missing');
      const shifted = time >= CUT_B;
      const value = shift(time);
      return shifted || isFloat ? new PythonFloat(value) : value;
    });
  const editedAlignment = {
    characters: keep.map((index) => alignment.characters[index]),
    character_start_times_seconds: adjustedTimes(
      alignment.character_start_times_seconds,
      startKinds,
    ),
    character_end_times_seconds: adjustedTimes(alignment.character_end_times_seconds, endKinds),
  };
  const newText = editedAlignment.characters.join('');
  assert(
    !newText.includes('Среда') && newText.includes('курсы. Внизу'),
    'updated alignment text is inconsistent',
  );
  const alignmentText = pythonJson(editedAlignment);
  await writeFile(files.alignmentPath, alignmentText);
  await writeFile(
    resolve(dirname(files.alignmentPath), 'scene-05.alignment.js'),
    `window.ALIGN = window.ALIGN || {};\nwindow.ALIGN["05"] = ${alignmentText};\n`,
  );
  await writeFile(files.v3VoicePath, await readFile(files.voicePath));
  await writeFile(files.v3AlignmentPath, alignmentText);
  return newText;
}

function voiceDuration(voicePath: string): number {
  const durationText = run(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', voicePath],
    true,
  ).trim();
  const duration = Number(durationText);
  assert(Number.isFinite(duration) && duration > 0, 'could not read edited voice duration');
  return duration;
}

async function updateSceneMetadata(film: string, duration: number): Promise<Scene> {
  const scenesPath = resolve(film, 'scenes.json');
  const source = await readFile(scenesPath, 'utf8');
  const scenes = parseScenes(source);
  const scene5Data = scenes.find((scene) => scene.n === 5);
  assert(scene5Data, 'scene 5 not found');
  const scene5Index = scenes.indexOf(scene5Data);
  scene5Data.duration = Math.round((scene5Data.duration - CUT) * 100) / 100;
  scene5Data.audioDuration = Math.round(duration * 100) / 100;
  await writeFile(
    scenesPath,
    `${pythonPrettyJson(scenes, sceneFloatPaths(source, scene5Index))}\n`,
  );
  return scene5Data;
}

async function updateSourceText(film: string): Promise<void> {
  const voiceInputPath = resolve(film, 'work/vo-input.md');
  const voiceInput = await readFile(voiceInputPath, 'utf8');
  const updatedVoiceInput = voiceInput.replace(
    ' «Среда и контуры» — в чём работает команда и где проходят границы среды.',
    '',
  );
  assert(updatedVoiceInput !== voiceInput, 'voice input sentence not found');
  await writeFile(voiceInputPath, updatedVoiceInput);

  const soundPlanPath = resolve(film, 'tools/make-sfx.mjs');
  let soundPlan = await readFile(soundPlanPath, 'utf8');
  for (const key of ['t(5, "Среда") - 0.7', 't(5, "Среда"), "pop"', 't(5, "границы")']) {
    const changed = soundPlan
      .split('\n')
      .filter((line) => !line.includes(key))
      .join('\n');
    assert(changed !== soundPlan, `sound event not found: ${key}`);
    soundPlan = changed;
  }
  await writeFile(soundPlanPath, soundPlan);
}

async function main(): Promise<void> {
  if (process.argv.includes('--help') || process.argv.includes('-h')) usage();
  if (process.argv.length !== 3) throw new Error('Expected one v5b film directory argument');
  const filmArg = process.argv[2];
  if (!filmArg) throw new Error('Expected one v5b film directory argument');
  const film = resolve(filmArg);
  await updatePage(film);
  await updateSceneFiles(film);
  const voiceFiles = await trimVoice(film);
  const text = await editAlignment(voiceFiles);
  const duration = voiceDuration(voiceFiles.voicePath);
  const scene5 = await updateSceneMetadata(film, duration);
  await updateSourceText(film);
  console.log(
    JSON.stringify(
      {
        cut: CUT,
        scene5,
        voice: Math.round(duration * 1000) / 1000,
        page: [PAGE_WIDTH, PAGE_HEIGHT - DY * 2],
        text,
      },
      null,
      2,
    ),
  );
}

await main();
