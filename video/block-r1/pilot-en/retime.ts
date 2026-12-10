import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeWave, PILOT_SAMPLE_RATE, readWave } from '../../_shared/pilot-en/wave.ts';

const TIMING = /^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})/gm;

export interface BlockR1RetimingSettings {
  durationMs: number;
  russianGap: { startMs: number; endMs: number; shiftMs: number };
  englishGap: { startMs: number; endMs: number };
  englishCueIndexes: [number, number];
  cuePaddingBeforeMs: number;
  cuePaddingAfterMs: number;
  cueSpacingMs: number;
  englishCursorMs: number;
  maxEnglishRetakeEndMs: number;
}

const DEFAULT_SETTINGS: BlockR1RetimingSettings = {
  durationMs: 283_500,
  russianGap: { startMs: 40_100, endMs: 66_400, shiftMs: 40_000 / 30 },
  englishGap: { startMs: 6_200, endMs: 42_650 },
  englishCueIndexes: [2, 11],
  cuePaddingBeforeMs: 20,
  cuePaddingAfterMs: 80,
  cueSpacingMs: 90,
  englishCursorMs: 7_155,
  maxEnglishRetakeEndMs: 41_433.3333333,
};

type CueShift = { start: number; end: number; delta: number };

export function milliseconds(stamp: string): number {
  const [hours, minutes, rest] = stamp.split(':');
  const [seconds, millis] = rest!.split('.');
  return ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(millis);
}

function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

function timestamp(value: number): string {
  const whole = roundHalfEven(value);
  const millis = ((whole % 1000) + 1000) % 1000;
  const secondsTotal = (whole - millis) / 1000;
  const seconds = secondsTotal % 60;
  const minutesTotal = (secondsTotal - seconds) / 60;
  const minutes = minutesTotal % 60;
  const hours = (minutesTotal - minutes) / 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function pcmPosition(ms: number): number {
  return roundHalfEven((ms * PILOT_SAMPLE_RATE) / 1000) * 2;
}

function place(destination: Buffer, startMs: number, chunk: Buffer): void {
  const position = pcmPosition(startMs);
  if (position < 0 || position + chunk.length > destination.length) {
    throw new Error('Retimed audio segment exceeds the output duration');
  }
  chunk.copy(destination, position);
}

function cueTimes(vtt: string): Array<[number, number]> {
  return [...vtt.matchAll(new RegExp(TIMING.source, 'gm'))].map((match) => [
    milliseconds(match[1]!),
    milliseconds(match[2]!),
  ]);
}

function buildCueShifts(vtt: string, settings: BlockR1RetimingSettings): CueShift[] {
  const cues = cueTimes(vtt).slice(...settings.englishCueIndexes);
  const shifts: CueShift[] = [];
  let cursor = settings.englishCursorMs;
  for (const [before, after] of cues) {
    const first = before - settings.cuePaddingBeforeMs;
    const last = after + settings.cuePaddingAfterMs;
    shifts.push({ start: before, end: after, delta: cursor - first });
    cursor += last - first + settings.cueSpacingMs;
  }
  if (cursor - settings.cueSpacingMs >= settings.maxEnglishRetakeEndMs) {
    throw new Error(`English retakes end too late: ${cursor - settings.cueSpacingMs}`);
  }
  return shifts;
}

export function retimeBlockR1Audio(
  russianWave: Buffer,
  englishWave: Buffer,
  englishVtt: string,
  settings: BlockR1RetimingSettings = DEFAULT_SETTINGS,
): { russian: Buffer; english: Buffer; shifts: CueShift[] } {
  const russian = readWave(russianWave);
  const english = readWave(englishWave);
  const expectedLength = pcmPosition(settings.durationMs);
  if (
    russian.sampleRate !== PILOT_SAMPLE_RATE ||
    english.sampleRate !== PILOT_SAMPLE_RATE ||
    russian.samples.length !== expectedLength ||
    english.samples.length !== expectedLength
  ) {
    throw new Error('Input tracks must cover the configured duration as mono PCM16 at 48000 Hz');
  }

  const russianRetimed = Buffer.from(russian.samples);
  const russianGapStart = pcmPosition(settings.russianGap.startMs);
  const russianGapEnd = pcmPosition(settings.russianGap.endMs);
  russianRetimed.fill(0, russianGapStart, russianGapEnd);
  const russianSegmentEnd = settings.russianGap.endMs - settings.russianGap.shiftMs;
  place(
    russianRetimed,
    settings.russianGap.startMs + settings.russianGap.shiftMs,
    russian.samples.subarray(russianGapStart, pcmPosition(russianSegmentEnd)),
  );

  const englishRetimed = Buffer.from(english.samples);
  const englishGapStart = pcmPosition(settings.englishGap.startMs);
  const englishGapEnd = pcmPosition(settings.englishGap.endMs);
  englishRetimed.fill(0, englishGapStart, englishGapEnd);
  const shifts = buildCueShifts(englishVtt, settings);
  let cursor = settings.englishCursorMs;
  const cues = cueTimes(englishVtt).slice(...settings.englishCueIndexes);
  for (const [before, after] of cues) {
    const first = before - settings.cuePaddingBeforeMs;
    const last = after + settings.cuePaddingAfterMs;
    place(englishRetimed, cursor, english.samples.subarray(pcmPosition(first), pcmPosition(last)));
    cursor += last - first + settings.cueSpacingMs;
  }
  return {
    russian: makeWave(russianRetimed),
    english: makeWave(englishRetimed),
    shifts,
  };
}

export function retimeBlockR1Captions(
  content: string,
  voice: 'ru' | 'en',
  caption: 'ru' | 'en' | 'he',
  shifts: CueShift[],
  settings: BlockR1RetimingSettings = DEFAULT_SETTINGS,
): string {
  return content.replace(
    new RegExp(TIMING.source, 'gm'),
    (match, startStamp: string, endStamp: string) => {
      const start = milliseconds(startStamp);
      const end = milliseconds(endStamp);
      let offset = 0;
      if (voice === 'ru') {
        if (settings.russianGap.startMs <= start && start < settings.russianGap.endMs)
          offset = settings.russianGap.shiftMs;
      } else {
        const shift = shifts.find(
          (item) => Math.abs(start - item.start) < 2 && Math.abs(end - item.end) < 2,
        );
        if (shift) offset = shift.delta;
        else if (
          caption === 'he' &&
          settings.englishGap.startMs <= start &&
          start < settings.englishGap.endMs
        ) {
          throw new Error(`Unaligned HE caption: ${match}`);
        }
      }
      return `${timestamp(start + offset)} --> ${timestamp(end + offset)}`;
    },
  );
}

export function retimeBlockR1(options: {
  russianPath: string;
  englishPath: string;
  vttsDirectory: string;
  outputDirectory: string;
  sourceDirectory: string;
}): void {
  const settings = DEFAULT_SETTINGS;
  const output = resolve(options.outputDirectory);
  mkdirSync(output, { recursive: true });
  const englishVtt = readFileSync(
    resolve(options.sourceDirectory, 'block-r1.deepgram.en.vtt'),
    'utf8',
  );
  const audio = retimeBlockR1Audio(
    readFileSync(options.russianPath),
    readFileSync(options.englishPath),
    englishVtt,
    settings,
  );
  writeFileSync(resolve(output, 'ru-retimed.wav'), audio.russian);
  writeFileSync(resolve(output, 'en-retimed.wav'), audio.english);
  const tracks = resolve(output, 'tracks');
  mkdirSync(tracks, { recursive: true });
  for (const voice of ['ru', 'en'] as const) {
    for (const caption of ['ru', 'en', 'he'] as const) {
      const filename =
        voice === 'ru' && caption === 'ru'
          ? 'block-r1.vtt'
          : `block-r1.${voice}-audio.${caption}.vtt`;
      const content = readFileSync(resolve(options.vttsDirectory, filename), 'utf8');
      writeFileSync(
        resolve(tracks, `${voice}-audio.${caption}.vtt`),
        retimeBlockR1Captions(content, voice, caption, audio.shifts, settings),
      );
    }
  }
  console.log('Retimed WAV tracks and captions.');
}

function main(): void {
  if (process.argv.length !== 6) {
    throw new Error(
      'Usage: retime.ts <RU PCM WAV> <EN PCM WAV> <built guide assets> <local output>',
    );
  }
  const sourceDirectory = resolve(dirname(dirname(fileURLToPath(import.meta.url))));
  retimeBlockR1({
    russianPath: process.argv[2]!,
    englishPath: process.argv[3]!,
    vttsDirectory: process.argv[4]!,
    outputDirectory: process.argv[5]!,
    sourceDirectory,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
