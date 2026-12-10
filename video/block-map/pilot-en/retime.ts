import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  makeWave,
  PILOT_SAMPLE_RATE,
  readWave,
  readWaveFile,
} from '../../_shared/pilot-en/wave.ts';

const TIMING = /^(\d+:\d+:\d+\.\d+) --> (\d+:\d+:\d+\.\d+)/gm;
const CUE_NUMBER = 15;
const DEFAULT_TAKE_WORDS: [number, number] = [49_143, 53_539];

export interface BlockMapTiming {
  durationMs: number;
  partCutsMs: number[];
  partHoldMs: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTiming(source: string): BlockMapTiming {
  const parsed: unknown = JSON.parse(source);
  if (
    !isRecord(parsed) ||
    typeof parsed.durationMs !== 'number' ||
    typeof parsed.partHoldMs !== 'number' ||
    !Array.isArray(parsed.partCutsMs)
  ) {
    throw new Error('Invalid block-map timing configuration');
  }
  const cutValues: unknown[] = parsed.partCutsMs;
  const cuts: number[] = [];
  for (const value of cutValues) {
    if (typeof value !== 'number') throw new Error('Part cuts must be millisecond numbers');
    cuts.push(value);
  }
  return { durationMs: parsed.durationMs, partCutsMs: cuts, partHoldMs: parsed.partHoldMs };
}

function parseChapters(source: string): Array<Record<string, unknown>> {
  const parsed: unknown = JSON.parse(source);
  if (!Array.isArray(parsed)) throw new Error('Chapter file must contain an array');
  const chapterValues: unknown[] = parsed;
  const chapters: Array<Record<string, unknown>> = [];
  for (const value of chapterValues) {
    if (!isRecord(value)) throw new Error('Chapter entries must be objects');
    chapters.push(value);
  }
  return chapters;
}

export function milliseconds(stamp: string): number {
  const [hours, minutes, rest] = stamp.split(':');
  const [seconds, millis] = rest!.split('.');
  return ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(millis);
}

function timestamp(value: number): string {
  const whole = Math.trunc(value);
  const millis = ((whole % 1000) + 1000) % 1000;
  const secondsTotal = (whole - millis) / 1000;
  const seconds = secondsTotal % 60;
  const minutesTotal = (secondsTotal - seconds) / 60;
  const minutes = minutesTotal % 60;
  const hours = (minutesTotal - minutes) / 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function shifted(time: number, cuts: number[], hold: number, endpoint: boolean): number {
  const pauses = cuts.filter((cut) => cut < time || (cut === time && !endpoint)).length;
  return time + pauses * hold;
}

function pcmPosition(ms: number, sampleRate: number): number {
  return ms * (sampleRate / 1000) * 2;
}

export function insertPartHolds(
  waveBytes: Buffer,
  durationMs: number,
  cuts: number[],
  holdMs: number,
): Buffer {
  const wave = readWave(waveBytes);
  if (
    wave.sampleRate !== PILOT_SAMPLE_RATE ||
    wave.samples.length !== pcmPosition(durationMs, wave.sampleRate)
  ) {
    throw new Error('Input track must cover the configured duration as mono PCM16 at 48000 Hz');
  }
  const boundaries = [0, ...cuts, durationMs];
  const segments = boundaries
    .slice(0, -1)
    .map((start, index) =>
      wave.samples.subarray(
        pcmPosition(start, wave.sampleRate),
        pcmPosition(boundaries[index + 1]!, wave.sampleRate),
      ),
    );
  const silence = Buffer.alloc(pcmPosition(holdMs, wave.sampleRate));
  const withHolds = Buffer.concat(
    segments.flatMap((segment, index) =>
      index < segments.length - 1 ? [segment, silence] : [segment],
    ),
  );
  return makeWave(withHolds, wave.sampleRate);
}

export function retimeSubtitles(
  content: string,
  sourceTiming: Array<[number, number]>,
  cuts: number[],
  hold: number,
  english: boolean,
  takeWords: [number, number] = DEFAULT_TAKE_WORDS,
): string {
  let matched = 0;
  const result = content.replace(
    new RegExp(TIMING.source, 'gm'),
    (match, startStamp: string, endStamp: string) => {
      matched += 1;
      const source = sourceTiming[matched - 1];
      if (!source)
        throw new Error(
          `Caption count ${matched} differs from audio cue count ${sourceTiming.length}: ${startStamp} --> ${endStamp}`,
        );
      let [start, end] = source;
      if (english && matched === CUE_NUMBER) [start, end] = takeWords;
      if (cuts.some((cut) => start < cut && cut < end)) {
        throw new Error(`Caption crosses a part cut at cue ${matched}: ${start}–${end} (${match})`);
      }
      return `${timestamp(shifted(start, cuts, hold, false))} --> ${timestamp(shifted(end, cuts, hold, true))}`;
    },
  );
  if (matched !== sourceTiming.length) {
    throw new Error(`Caption count ${matched} differs from audio cue count ${sourceTiming.length}`);
  }
  return result;
}

export interface BlockMapRetimeOptions {
  russianPath: string;
  englishPath: string;
  takePath: string;
  outputDirectory: string;
  sourceDirectory: string;
  timing: BlockMapTiming;
  cueStartMs?: number;
  cueEndMs?: number;
  takeAtMs?: number;
  takeWords?: [number, number];
}

export function retimeBlockMap(options: BlockMapRetimeOptions): void {
  const russian = readWaveFile(options.russianPath);
  const english = readWaveFile(options.englishPath);
  const take = readWaveFile(options.takePath);
  const { durationMs, partCutsMs, partHoldMs } = options.timing;
  const durationBytes = pcmPosition(durationMs, PILOT_SAMPLE_RATE);
  if ([russian, english, take].some((wave) => wave.sampleRate !== PILOT_SAMPLE_RATE)) {
    throw new Error('Expected mono PCM16 at 48000 Hz');
  }
  if (
    russian.samples.length !== english.samples.length ||
    russian.samples.length !== durationBytes
  ) {
    throw new Error('Input tracks must cover the original film duration');
  }

  const cueStart = options.cueStartMs ?? 49_000;
  const cueEnd = options.cueEndMs ?? 53_706;
  const takeAt = options.takeAtMs ?? 49_025;
  const window = Buffer.alloc(pcmPosition(cueEnd - cueStart, PILOT_SAMPLE_RATE));
  const first = pcmPosition(takeAt - cueStart, PILOT_SAMPLE_RATE);
  if (first + take.samples.length > window.length)
    throw new Error('The take crosses the start of cue 16');
  take.samples.copy(window, first);
  const retaken = Buffer.concat([
    english.samples.subarray(0, pcmPosition(cueStart, PILOT_SAMPLE_RATE)),
    window,
    english.samples.subarray(pcmPosition(cueEnd, PILOT_SAMPLE_RATE)),
  ]);
  if (retaken.length !== english.samples.length)
    throw new Error('Retaken English track changed duration');

  writeFileSync(
    resolve(options.outputDirectory, 'ru-retimed.wav'),
    insertPartHolds(makeWave(russian.samples), durationMs, partCutsMs, partHoldMs),
  );
  writeFileSync(
    resolve(options.outputDirectory, 'en-retimed.wav'),
    insertPartHolds(makeWave(retaken), durationMs, partCutsMs, partHoldMs),
  );

  const source = resolve(options.sourceDirectory);
  const translations: Record<string, string> = {};
  for (const language of ['ru', 'en', 'he']) {
    const suffix = language === 'ru' ? '' : `.${language}`;
    translations[language] = readFileSync(resolve(source, `block-map${suffix}.vtt`), 'utf8');
  }
  const englishVtt = readFileSync(resolve(options.outputDirectory, 'block-map.en.v1.vtt'), 'utf8');
  const tracks = resolve(options.outputDirectory, 'tracks');
  mkdirSync(tracks, { recursive: true });
  const voices: Array<{ voice: 'ru' | 'en'; base: string }> = [
    { voice: 'ru', base: translations.ru! },
    { voice: 'en', base: englishVtt },
  ];
  for (const { voice, base } of voices) {
    const sourceTiming = [...base.matchAll(new RegExp(TIMING.source, 'gm'))].map(
      (match) => [milliseconds(match[1]!), milliseconds(match[2]!)] as [number, number],
    );
    for (const [language, content] of Object.entries(translations)) {
      const text = voice === 'en' && language === 'en' ? englishVtt : content;
      const retimed = retimeSubtitles(
        text,
        sourceTiming,
        partCutsMs,
        partHoldMs,
        voice === 'en',
        options.takeWords,
      );
      writeFileSync(resolve(tracks, `${voice}-audio.${language}.vtt`), retimed);
    }
  }

  for (const language of ['en', 'he']) {
    const chapterPath = resolve(source, `block-map.chapters.${language}.json`);
    const chapters = parseChapters(readFileSync(chapterPath, 'utf8'));
    const starts = [0, ...partCutsMs.map((cut) => shifted(cut, partCutsMs, partHoldMs, true))];
    const speeches = [0, ...partCutsMs.map((cut) => shifted(cut, partCutsMs, partHoldMs, false))];
    const ends = [...starts.slice(1), shifted(durationMs, partCutsMs, partHoldMs, false)];
    if (chapters.length !== starts.length)
      throw new Error(`Chapter count differs from part cuts for ${language}`);
    chapters.forEach((chapter, index) => {
      chapter.start = starts[index]! / 1000;
      chapter.titleStart = starts[index]! / 1000;
      chapter.speechStart = speeches[index]! / 1000;
      chapter.end = ends[index]! / 1000;
    });
    writeFileSync(
      resolve(options.outputDirectory, `chapters.${language}.json`),
      `${JSON.stringify(chapters)}\n`,
    );
  }
  console.log(
    'Unchanged EN PCM before cue 15 and after the cue 16 boundary. Five equal pauses inserted in each voice.',
  );
}

function main(): void {
  if (process.argv.length !== 6) {
    throw new Error(
      'Usage: retime.ts <RU PCM WAV> <EN v1 PCM WAV> <take PCM WAV> <pilot-out/block-map>',
    );
  }
  const sourceDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const timing = parseTiming(
    readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'timing.json'), 'utf8'),
  );
  retimeBlockMap({
    russianPath: process.argv[2]!,
    englishPath: process.argv[3]!,
    takePath: process.argv[4]!,
    outputDirectory: process.argv[5]!,
    sourceDirectory,
    timing,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
