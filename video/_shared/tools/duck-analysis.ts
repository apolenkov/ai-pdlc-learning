import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { monoSamples, readWav, rmsRatio, rmsWindows } from './duck-audio.ts';
import { writeDuckChart } from './duck-chart.ts';
import type { ChartWord } from './duck-chart.ts';

export interface DuckOptions {
  stems: string;
  attack: number;
  short: number;
  context: number;
  mp4: string;
  film: string;
  out: string;
  png?: string;
}

interface Word {
  t0: number;
  t1: number;
  text: string;
}

interface Scene extends Record<string, unknown> {
  n: string | number;
  duration: number;
  overlay?: unknown;
}

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

interface WindowMeasurement extends ChartWord {
  word: string;
  dur: number;
  mode: 'word' | 'phrase';
  window: [number, number];
  db: number;
  db_full: number | null;
  db_steady: number | null;
  windows: number;
}

interface SkippedWord {
  word: string;
  t0: number;
  t1: number;
  dur: number;
  reason: 'no-letters' | 'music-silent';
}

interface MixData {
  sampleRate: number;
  frames: number;
  music: Float64Array;
  ducked: Float64Array;
  starts: number[];
  musicRms: Float64Array;
  duckedRms: Float64Array;
  voiced: boolean[];
  audible: boolean[];
  instantDb: Float64Array;
  bytes: Record<'voice' | 'sfx' | 'music' | 'music-ducked', Buffer>;
  mp4Bytes: Buffer;
}

interface WordResult {
  measured: WindowMeasurement[];
  skipped: SkippedWord[];
}

interface FileRef {
  path: string;
  sha256: string;
}

function itemAt<T>(items: ArrayLike<T>, index: number, label: string): T {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) {
    throw new Error(`${label} index ${index} is outside the available data`);
  }
  const item = items[index];
  if (item === undefined) throw new Error(`${label} index ${index} has no value`);
  return item;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseScenes(json: string): Scene[] {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || !value.every(isScene)) {
    throw new Error('scenes.json must contain scene numbers and durations');
  }
  return value;
}

function isScene(value: unknown): value is Scene {
  return (
    isRecord(value) &&
    (typeof value.n === 'string' || typeof value.n === 'number') &&
    typeof value.duration === 'number'
  );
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
  return {
    characters: value.characters,
    character_start_times_seconds: value.character_start_times_seconds,
    character_end_times_seconds: value.character_end_times_seconds,
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'number');
}

function roundLikePython(value: number, digits: number): number {
  const factor = 10 ** digits;
  const scaled = value * factor;
  const lower = Math.floor(scaled);
  const part = scaled - lower;
  if (Math.abs(part - 0.5) < 1e-12) return (lower % 2 === 0 ? lower : lower + 1) / factor;
  return Math.round(scaled) / factor;
}

function median(values: number[]): number {
  if (values.length === 0) return Number.NaN;
  const ordered = [...values].sort((left, right) => left - right);
  const middle = Math.floor(ordered.length / 2);
  if (ordered.length % 2 === 1) return itemAt(ordered, middle, 'median');
  return (itemAt(ordered, middle - 1, 'median') + itemAt(ordered, middle, 'median')) / 2;
}

function stats(key: 'db' | 'db_full' | 'db_steady', measured: WindowMeasurement[]) {
  const values = measured
    .map((item) => item[key])
    .filter((value): value is number => value !== null);
  return {
    min: roundLikePython(Math.min(...values), 2),
    median: roundLikePython(median(values), 2),
    max: roundLikePython(Math.max(...values), 2),
  };
}

function isAlphanumeric(value: string): boolean {
  return /[\p{L}\p{N}]/u.test(value);
}

function sampleSpan(t0: number, t1: number, sampleRate: number, frames: number): [number, number] {
  const start = roundLikePython(t0 * sampleRate, 0);
  const end = roundLikePython(t1 * sampleRate, 0);
  return [Math.max(0, start), Math.min(frames, end)];
}

async function readMix(options: DuckOptions): Promise<MixData> {
  const paths = {
    voice: resolve(options.stems, 'voice.wav'),
    sfx: resolve(options.stems, 'sfx.wav'),
    music: resolve(options.stems, 'music.wav'),
    'music-ducked': resolve(options.stems, 'music-ducked.wav'),
  };
  const [voiceBytes, sfxBytes, musicBytes, duckedBytes, mp4Bytes] = await Promise.all([
    readFile(paths.voice),
    readFile(paths.sfx),
    readFile(paths.music),
    readFile(paths['music-ducked']),
    readFile(options.mp4),
  ]);
  const musicAudio = readWav(paths.music, musicBytes);
  const duckedAudio = readWav(paths['music-ducked'], duckedBytes);
  const voiceAudio = readWav(paths.voice, voiceBytes);
  if (
    musicAudio.sampleRate !== duckedAudio.sampleRate ||
    musicAudio.sampleRate !== voiceAudio.sampleRate
  ) {
    throw new Error('WAVE sample rates do not match');
  }

  const frames = Math.min(musicAudio.frames, duckedAudio.frames, voiceAudio.frames);
  const music = monoSamples(musicAudio, frames);
  const ducked = monoSamples(duckedAudio, frames);
  const voice = monoSamples(voiceAudio, frames);
  const win = Math.trunc(0.04 * musicAudio.sampleRate);
  const hop = Math.trunc(0.005 * musicAudio.sampleRate);
  const starts: number[] = [];
  for (let start = 0; start < frames - win; start += hop) starts.push(start);

  const musicRms = rmsWindows(music, starts, win);
  const duckedRms = rmsWindows(ducked, starts, win);
  const voiceRms = rmsWindows(voice, starts, win);
  const voicePeak = Math.max(...voiceRms);
  const musicPeak = Math.max(...musicRms);
  return {
    sampleRate: musicAudio.sampleRate,
    frames,
    music,
    ducked,
    starts,
    musicRms,
    duckedRms,
    voiced: Array.from(voiceRms, (value) => value > voicePeak * 10 ** (-40 / 20)),
    audible: Array.from(musicRms, (value) => value > musicPeak * 10 ** (-40 / 20)),
    instantDb: musicRms.map(
      (value, index) =>
        20 *
        Math.log10(
          Math.max(value, 1e-12) / Math.max(itemAt(duckedRms, index, 'ducked RMS'), 1e-12),
        ),
    ),
    bytes: { voice: voiceBytes, sfx: sfxBytes, music: musicBytes, 'music-ducked': duckedBytes },
    mp4Bytes,
  };
}

async function parseSceneWords(
  scenes: Scene[],
  film: string,
): Promise<{ words: Word[]; files: string[] }> {
  const words: Word[] = [];
  const files: string[] = [];
  let accumulated = 0;
  for (const scene of scenes) {
    if (scene.overlay) continue;
    const number = String(scene.n);
    const paths = [
      resolve(film, `assets/vo/scene-${number}.alignment.json`),
      resolve(film, `assets/vo/scene-${number.padStart(2, '0')}.alignment.json`),
    ];
    const alignmentPath = paths.find((path) => existsSync(path));
    if (!alignmentPath) throw new Error(`alignment for scene ${number} not found`);
    files.push(alignmentPath);
    const alignment = parseAlignment(await readFile(alignmentPath, 'utf8'));
    let token: Array<[number, number, string]> = [];
    const appendToken = () => {
      if (token.length === 0) return;
      words.push({
        t0: accumulated + Math.min(...token.map(([start]) => start)),
        t1: accumulated + Math.max(...token.map(([, end]) => end)),
        text: token.map(([, , character]) => character).join(''),
      });
      token = [];
    };
    const length = Math.min(
      alignment.characters.length,
      alignment.character_start_times_seconds.length,
      alignment.character_end_times_seconds.length,
    );
    for (let index = 0; index < length; index += 1) {
      const character = itemAt(alignment.characters, index, 'alignment character');
      if (character.trim() === '') appendToken();
      else
        token.push([
          itemAt(alignment.character_start_times_seconds, index, 'alignment start time'),
          itemAt(alignment.character_end_times_seconds, index, 'alignment end time'),
          character,
        ]);
    }
    appendToken();
    accumulated += scene.duration;
  }
  return { words, files };
}

function selectedWindows(t0: number, t1: number, mix: MixData, win: number): number[] {
  const [start, end] = sampleSpan(t0, t1, mix.sampleRate, mix.frames);
  const selected: number[] = [];
  for (let index = 0; index < mix.starts.length; index += 1) {
    const sample = itemAt(mix.starts, index, 'window start');
    const voiced = itemAt(mix.voiced, index, 'voice window');
    const audible = itemAt(mix.audible, index, 'music window');
    const inWindow = sample >= start && sample + win <= end;
    if (inWindow && voiced && audible) selected.push(index);
  }
  if (selected.length >= 2) return selected;
  return mix.starts.flatMap((sample, index) => {
    const audible = itemAt(mix.audible, index, 'music window');
    return sample >= start && sample + win <= end && audible ? [index] : [];
  });
}

function expandedWindow(words: Word[], index: number, options: DuckOptions): [number, number] {
  const word = itemAt(words, index, 'word');
  let start = word.t0;
  let end = word.t1;
  const previous = index > 0 ? itemAt(words, index - 1, 'previous word') : undefined;
  if (previous && isAlphanumeric(previous.text) && word.t0 - previous.t1 <= options.context) {
    start = previous.t0;
  }
  const next = index + 1 < words.length ? itemAt(words, index + 1, 'next word') : undefined;
  if (next && isAlphanumeric(next.text) && next.t0 - word.t1 <= options.context) {
    end = next.t1;
  }
  return [start, end];
}

function measureOne(
  words: Word[],
  index: number,
  options: DuckOptions,
  mix: MixData,
): { measured?: WindowMeasurement; skipped?: SkippedWord } {
  const word = itemAt(words, index, 'word');
  const skippedWord = (reason: SkippedWord['reason']): { skipped: SkippedWord } => ({
    skipped: {
      word: word.text,
      t0: roundLikePython(word.t0, 3),
      t1: roundLikePython(word.t1, 3),
      dur: roundLikePython(word.t1 - word.t0, 3),
      reason,
    },
  });
  if (!isAlphanumeric(word.text)) return skippedWord('no-letters');

  const win = Math.trunc(0.04 * mix.sampleRate);
  let window: [number, number] = [word.t0, word.t1];
  let selected = selectedWindows(word.t0, word.t1, mix, win);
  let mode: WindowMeasurement['mode'] = 'word';
  if (word.t1 - word.t0 < options.short || selected.length < 4) {
    window = expandedWindow(words, index, options);
    selected = selectedWindows(window[0], window[1], mix, win);
    mode = 'phrase';
  }
  if (selected.length === 0) return skippedWord('music-silent');

  const [start, end] = sampleSpan(word.t0, word.t1, mix.sampleRate, mix.frames);
  const full = rmsRatio(mix.music, mix.ducked, start, end);
  const [steadyStart, steadyEnd] = sampleSpan(
    word.t0 + options.attack / 1000,
    word.t1,
    mix.sampleRate,
    mix.frames,
  );
  const steady = rmsRatio(mix.music, mix.ducked, steadyStart, steadyEnd) ?? full;
  return {
    measured: {
      word: word.text,
      t0: roundLikePython(word.t0, 3),
      t1: roundLikePython(word.t1, 3),
      dur: roundLikePython(word.t1 - word.t0, 3),
      mode,
      window: [roundLikePython(window[0], 3), roundLikePython(window[1], 3)],
      db: roundLikePython(
        median(selected.map((item) => itemAt(mix.instantDb, item, 'instant duck level'))),
        2,
      ),
      db_full: full === null ? null : roundLikePython(full, 2),
      db_steady: steady === null ? null : roundLikePython(steady, 2),
      windows: selected.length,
    },
  };
}

function measureWords(words: Word[], options: DuckOptions, mix: MixData): WordResult {
  const result: WordResult = { measured: [], skipped: [] };
  for (let index = 0; index < words.length; index += 1) {
    const item = measureOne(words, index, options, mix);
    if (item.measured) result.measured.push(item.measured);
    if (item.skipped) result.skipped.push(item.skipped);
  }
  return result;
}

function fileRef(path: string, bytes: Buffer): FileRef {
  return { path: resolve(path), sha256: createHash('sha256').update(bytes).digest('hex') };
}

async function makeReceipt(
  options: DuckOptions,
  mix: MixData,
  words: Word[],
  alignmentFiles: string[],
  result: WordResult,
) {
  const main = stats('db', result.measured);
  const reference = {
    full: stats('db_full', result.measured),
    steady: stats('db_steady', result.measured),
  };
  const below3 = result.measured.filter((item) => item.db < 3);
  const below3OwnInterval = result.measured.filter(
    (item) => item.db_full !== null && item.db_full < 3,
  );
  const alignment = await Promise.all(
    alignmentFiles.map(async (path) => fileRef(path, await readFile(path))),
  );
  return {
    mp4: fileRef(options.mp4, mix.mp4Bytes),
    stems: {
      voice: fileRef(resolve(options.stems, 'voice.wav'), mix.bytes.voice),
      sfx: fileRef(resolve(options.stems, 'sfx.wav'), mix.bytes.sfx),
      music: fileRef(resolve(options.stems, 'music.wav'), mix.bytes.music),
      'music-ducked': fileRef(
        resolve(options.stems, 'music-ducked.wav'),
        mix.bytes['music-ducked'],
      ),
    },
    alignment,
    alignmentWords: words.length,
    attack_ms: options.attack,
    short_s: options.short,
    context_s: options.context,
    words_measured: result.measured.length,
    words_skipped: result.skipped.length,
    words_phrase_mode: result.measured.filter((item) => item.mode === 'phrase').length,
    min: main.min,
    median: main.median,
    max: main.max,
    words: result.measured.length,
    reference,
    below3,
    below3_own_interval: below3OwnInterval,
    perWord: result.measured,
    skipped: result.skipped,
  };
}

function printSummary(
  words: Word[],
  result: WordResult,
  receipt: Awaited<ReturnType<typeof makeReceipt>>,
): void {
  const low = [...result.measured].sort((left, right) => left.db - right.db).slice(0, 5);
  const high = [...result.measured].sort((left, right) => right.db - left.db).slice(0, 5);
  console.log(
    `слов alignment ${words.length}: измерено ${result.measured.length} (в окне фразы ${receipt.words_phrase_mode}), пропущено ${result.skipped.length}`,
  );
  console.log(
    '  пропуски:',
    result.skipped.map((item) => `${item.word}[${item.reason}]`).join(', '),
  );
  console.log(
    '  ниже 3 дБ (основной замер):',
    receipt.below3.map((item) => [item.word, item.db]),
  );
  console.log(
    '  ниже 3 дБ (собственный интервал слова):',
    receipt.below3_own_interval.map((item) => [item.word, item.db_full]),
  );
  console.log(
    `  дак по словам: ${formatDb(receipt.min)} … ${formatDb(receipt.median)} … ${formatDb(receipt.max)} дБ`,
  );
  console.log(
    `  справка (без маски голоса): full ${formatDb(receipt.reference.full.min)}…${formatDb(receipt.reference.full.max)}, steady ${formatDb(receipt.reference.steady.min)}…${formatDb(receipt.reference.steady.max)}`,
  );
  console.log('  тише всех:', low.map((item) => `${item.word}=${formatDb(item.db)}`).join(', '));
  console.log('  глубже всех:', high.map((item) => `${item.word}=${formatDb(item.db)}`).join(', '));
}

function formatDb(value: number): string {
  const formatted = value.toFixed(2);
  return value >= 0 && !Object.is(value, -0) ? `+${formatted}` : formatted;
}

export async function runDuck(options: DuckOptions): Promise<void> {
  const mix = await readMix(options);
  const film = resolve(options.film);
  const scenes = parseScenes(await readFile(resolve(film, 'scenes.json'), 'utf8'));
  const parsedWords = await parseSceneWords(scenes, film);
  const result = measureWords(parsedWords.words, options, mix);
  const receipt = await makeReceipt(options, mix, parsedWords.words, parsedWords.files, result);
  await writeFile(options.out, `${JSON.stringify(receipt, null, 1)}\n`);
  printSummary(parsedWords.words, result, receipt);
  if (options.png) {
    // Match Python: plotting is optional and any backend or output-path error leaves the receipt intact.
    try {
      writeDuckChart(options.png, {
        sampleRate: mix.sampleRate,
        starts: mix.starts,
        musicRms: mix.musicRms,
        duckedRms: mix.duckedRms,
        words: result.measured,
      });
      console.log('  график:', options.png);
    } catch (error) {
      console.error('  график не построен:', error instanceof Error ? error.message : error);
    }
  }
}
