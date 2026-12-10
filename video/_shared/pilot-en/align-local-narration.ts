import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeWave, PILOT_SAMPLE_RATE, readWaveFile } from './wave.ts';

const FPS = 30;
const SAMPLES_PER_FRAME = PILOT_SAMPLE_RATE / FPS;
const LEAD_FRAMES = 2;
const TIME_PATTERN = '(\\d+):(\\d+):(\\d+)\\.(\\d{3})';
const TIMING = new RegExp(`^${TIME_PATTERN} --> ${TIME_PATTERN}`, 'gm');

type Cue = { start: number; end: number; text: string };
type TimedPoint = { time: number; position: number };
type SceneTiming = {
  before: number;
  after: number;
  first: number;
  last: number;
  points: TimedPoint[];
};
type Plan = Record<string, { start: number; end: number }>;
type Transcript = {
  transcription: Array<{
    tokens: Array<{
      text: string;
      offsets: { from: number; to: number };
    }>;
  }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePlan(source: string): Plan {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed)) throw new Error('Narration plan must be an object');
  const plan: Plan = {};
  for (const [scene, value] of Object.entries(parsed)) {
    if (!isRecord(value) || typeof value.start !== 'number' || typeof value.end !== 'number') {
      throw new Error(`Invalid narration plan entry: ${scene}`);
    }
    plan[scene] = { start: value.start, end: value.end };
  }
  return plan;
}

function parseTranscript(source: string): Transcript {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed) || !Array.isArray(parsed.transcription)) {
    throw new Error('ASR transcription must be an array');
  }
  const transcription: Transcript['transcription'] = [];
  for (const partValue of parsed.transcription) {
    if (!isRecord(partValue) || !Array.isArray(partValue.tokens))
      throw new Error('Invalid ASR transcription part');
    const tokens: Transcript['transcription'][number]['tokens'] = [];
    for (const tokenValue of partValue.tokens) {
      if (
        !isRecord(tokenValue) ||
        typeof tokenValue.text !== 'string' ||
        !isRecord(tokenValue.offsets) ||
        typeof tokenValue.offsets.from !== 'number' ||
        typeof tokenValue.offsets.to !== 'number'
      ) {
        throw new Error('Invalid ASR token');
      }
      tokens.push({
        text: tokenValue.text,
        offsets: { from: tokenValue.offsets.from, to: tokenValue.offsets.to },
      });
    }
    transcription.push({ tokens });
  }
  return { transcription };
}

function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

function milliseconds(groups: string[]): number {
  const [hours, minutes, seconds, millis] = groups.map(Number);
  return ((hours! * 60 + minutes!) * 60 + seconds!) * 1000 + millis!;
}

function timestamp(value: number): string {
  let seconds = roundHalfEven(value);
  const fraction = ((seconds % 1000) + 1000) % 1000;
  seconds = (seconds - fraction) / 1000;
  const wholeSeconds = seconds % 60;
  seconds = (seconds - wholeSeconds) / 60;
  const minutes = seconds % 60;
  const hours = (seconds - minutes) / 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(fraction).padStart(3, '0')}`;
}

function scriptLetters(text: string): string {
  return text
    .replace(/<[^>]+>/gu, '')
    .toLowerCase()
    .replace(/ß/gu, 'ss')
    .replace(/ς/gu, 'σ')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function heardLetters(transcript: Transcript): { letters: string; times: Array<[number, number]> } {
  const letters: string[] = [];
  const times: Array<[number, number]> = [];
  for (const part of transcript.transcription) {
    for (const token of part.tokens) {
      if (token.text.startsWith('[_')) continue;
      const string = scriptLetters(token.text);
      const { from: start, to: end } = token.offsets;
      for (let index = 0; index < string.length; index += 1) {
        const width = (end - start) / string.length;
        letters.push(string[index]!);
        times.push([start + index * width, start + (index + 1) * width]);
      }
    }
  }
  return { letters: letters.join(''), times };
}

function matchingBlocks(a: string, b: string): Array<[number, number, number]> {
  const positions = new Map<string, number[]>();
  for (let index = 0; index < b.length; index += 1) {
    const matches = positions.get(b[index]!) ?? [];
    matches.push(index);
    positions.set(b[index]!, matches);
  }

  function longest(alo: number, ahi: number, blo: number, bhi: number): [number, number, number] {
    let bestI = alo;
    let bestJ = blo;
    let bestSize = 0;
    let previous = new Map<number, number>();
    for (let i = alo; i < ahi; i += 1) {
      const current = new Map<number, number>();
      for (const j of positions.get(a[i]!) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const size = (previous.get(j - 1) ?? 0) + 1;
        current.set(j, size);
        if (size > bestSize) {
          bestI = i - size + 1;
          bestJ = j - size + 1;
          bestSize = size;
        }
      }
      previous = current;
    }
    while (bestI > alo && bestJ > blo && a[bestI - 1] === b[bestJ - 1]) {
      bestI -= 1;
      bestJ -= 1;
      bestSize += 1;
    }
    while (
      bestI + bestSize < ahi &&
      bestJ + bestSize < bhi &&
      a[bestI + bestSize] === b[bestJ + bestSize]
    )
      bestSize += 1;
    return [bestI, bestJ, bestSize];
  }

  const pending: Array<[number, number, number, number]> = [[0, a.length, 0, b.length]];
  const blocks: Array<[number, number, number]> = [];
  while (pending.length > 0) {
    const [alo, ahi, blo, bhi] = pending.pop()!;
    const [i, j, size] = longest(alo, ahi, blo, bhi);
    if (size === 0) continue;
    if (alo < i && blo < j) pending.push([alo, i, blo, j]);
    if (i + size < ahi && j + size < bhi) pending.push([i + size, ahi, j + size, bhi]);
    blocks.push([i, j, size]);
  }
  blocks.sort((left, right) => left[0] - right[0] || left[1] - right[1]);

  const collapsed: Array<[number, number, number]> = [];
  for (const block of blocks) {
    const previous = collapsed.at(-1);
    if (
      previous &&
      previous[0] + previous[2] === block[0] &&
      previous[1] + previous[2] === block[1]
    ) {
      previous[2] += block[2];
    } else {
      collapsed.push([...block]);
    }
  }
  collapsed.push([a.length, b.length, 0]);
  return collapsed;
}

function interpolate(points: TimedPoint[], at: number): number {
  let index = 0;
  while (index < points.length && points[index]!.time < at) index += 1;
  const start = index === 0 ? points[0]! : points[index - 1]!;
  const end = index === 0 ? points[1]! : points[Math.min(index, points.length - 1)]!;
  return roundHalfEven(
    start.position +
      ((at - start.time) * (end.position - start.position)) / (end.time - start.time),
  );
}

function sourceCues(captions: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of captions.split('\n\n')) {
    const timing = new RegExp(TIMING.source, 'm').exec(block);
    if (!timing || block.startsWith('screen-')) continue;
    const lineEnd = block.indexOf('\n', timing.index + timing[0].length);
    if (lineEnd < 0) continue;
    const bounds: string[] = [];
    for (let index = 1; index <= 8; index += 1) {
      const value = timing[index];
      if (value === undefined) throw new Error('Incomplete VTT timestamp');
      bounds.push(value);
    }
    cues.push({
      start: milliseconds(bounds.slice(0, 4)),
      end: milliseconds(bounds.slice(4, 8)),
      text: scriptLetters(block.slice(lineEnd + 1)),
    });
  }
  return cues;
}

function sceneMap(cues: Cue[], transcript: Transcript, duration: number) {
  const expected = cues.map((cue) => cue.text).join('');
  const heard = heardLetters(transcript);
  const blocks = matchingBlocks(expected, heard.letters);
  const aligned = new Map<number, [number, number]>();
  for (const [expectedPosition, heardPosition, size] of blocks) {
    for (let shift = 0; shift < size; shift += 1) {
      aligned.set(expectedPosition + shift, heard.times[heardPosition + shift]!);
    }
  }

  let position = 0;
  const points = new Map<number, number>();
  for (const cue of cues) {
    const matching = Array.from({ length: cue.text.length }, (_, index) =>
      aligned.get(position + index),
    ).filter((value): value is [number, number] => value !== undefined);
    if (matching.length === 0)
      throw new Error(`No aligned words for cue at ${timestamp(cue.start)}`);
    const begin = Math.max(0, Math.min(matching[0]![0], duration - 1));
    const end = Math.max(begin + 1, Math.min(matching.at(-1)![1], duration));
    points.set(cue.start, roundHalfEven(begin));
    points.set(cue.end, roundHalfEven(end));
    position += cue.text.length;
  }
  const ratio =
    expected.length + heard.letters.length === 0
      ? 1
      : (2 * blocks.reduce((sum, block) => sum + block[2], 0)) /
        (expected.length + heard.letters.length);
  return { points, score: ratio, expected: expected.length, recognized: heard.letters.length };
}

function alignCaptionTimes(captions: string, timing: SceneTiming[]): string {
  return captions.replace(
    new RegExp(TIMING.source, 'gm'),
    (
      match,
      h1: string,
      m1: string,
      s1: string,
      ms1: string,
      h2: string,
      m2: string,
      s2: string,
      ms2: string,
      matchOffset: number,
    ) => {
      const start = milliseconds([h1, m1, s1, ms1]);
      const end = milliseconds([h2, m2, s2, ms2]);
      const previousLine =
        captions.slice(0, matchOffset).replace(/\n+$/u, '').split('\n').at(-1) ?? '';
      for (const scene of timing) {
        if (scene.before <= start && start < scene.after && end <= scene.after) {
          const offset = (scene.first * 1000) / FPS;
          const ceiling = Math.floor((scene.last * 1000) / FPS);
          const begin = previousLine.startsWith('screen-')
            ? start - scene.before
            : interpolate(scene.points, start);
          const finish = previousLine.startsWith('screen-')
            ? end - scene.before
            : interpolate(scene.points, end);
          const a = Math.max(Math.ceil(offset), roundHalfEven(offset + begin));
          const b = Math.min(ceiling, Math.max(a + 1, roundHalfEven(offset + finish)));
          if (a >= b) throw new Error(`Degenerate localized cue: ${match}`);
          return `${timestamp(a)} --> ${timestamp(b)}`;
        }
      }
      throw new Error(`Original caption crosses a scene: ${match}`);
    },
  );
}

export function alignLocalNarration(mediaDirectory: string, outputDirectory: string): void {
  const media = resolve(mediaDirectory);
  const output = resolve(outputDirectory);
  const film = basename(output);
  const local = resolve(output, 'en-synthesis');
  const plan = parsePlan(readFileSync(resolve(output, 'en-narration-plan.json'), 'utf8'));
  const order = Object.keys(plan).sort((left, right) => plan[left]!.start - plan[right]!.start);
  const captions: Record<string, string> = {};
  for (const language of ['ru', 'en', 'he']) {
    const name = language === 'ru' ? `${film}.vtt` : `${film}.ru-audio.${language}.vtt`;
    captions[language] = readFileSync(resolve(media, name), 'utf8');
  }
  const original = sourceCues(captions.en!);
  const waveformParts: Buffer[] = [];
  const timing: SceneTiming[] = [];
  const report = [
    'scene\tchar_similarity\texpected_chars\trecognized_chars\tfirst_cue_ms\tlast_cue_ms',
  ];
  let totalFrames = 0;

  for (const scene of order) {
    const sourcePath = resolve(local, `scene-${scene}.wav`);
    const source = readWaveFile(sourcePath);
    if (source.sampleRate !== PILOT_SAMPLE_RATE)
      throw new Error(`Unexpected PCM format in ${sourcePath}`);
    if (!source.samples.length) throw new Error(`Incomplete PCM data in ${sourcePath}`);
    const samples = source.samples.length / 2;
    const transcript = parseTranscript(readFileSync(resolve(local, `asr-${scene}.json`), 'utf8'));
    const leadSamples = LEAD_FRAMES * SAMPLES_PER_FRAME;
    waveformParts.push(Buffer.alloc(leadSamples * 2), source.samples);
    const before = roundHalfEven(plan[scene]!.start * 1000);
    const after = roundHalfEven(plan[scene]!.end * 1000);
    const frameCount = Math.max(
      Math.ceil(samples / SAMPLES_PER_FRAME) + LEAD_FRAMES + 1,
      roundHalfEven(((after - before) * FPS) / 1000),
    );
    const paddingSamples = frameCount * SAMPLES_PER_FRAME - leadSamples - samples;
    waveformParts.push(Buffer.alloc(paddingSamples * 2));
    const cues = original.filter((cue) => before <= cue.start && cue.start < after);
    const duration = (samples * 1000) / PILOT_SAMPLE_RATE;
    const mapped = sceneMap(cues, transcript, duration);
    const leadMs = (LEAD_FRAMES * 1000) / FPS;
    const points = Array.from(mapped.points, ([time, position]) => ({
      time,
      position: roundHalfEven(position + leadMs),
    })).sort((left, right) => left.time - right.time);
    report.push(
      `${scene}\t${mapped.score.toFixed(4)}\t${mapped.expected}\t${mapped.recognized}\t${Math.min(...points.map((point) => point.position))}\t${Math.max(...points.map((point) => point.position))}`,
    );
    if (!mapped.points.has(before)) mapped.points.set(before, 0);
    if (!mapped.points.has(after)) mapped.points.set(after, roundHalfEven(duration + leadMs));
    timing.push({
      before,
      after,
      first: totalFrames,
      last: totalFrames + frameCount,
      points: Array.from(mapped.points, ([time, position]) => ({
        time,
        position: roundHalfEven(position + leadMs),
      })).sort((left, right) => left.time - right.time),
    });
    totalFrames += frameCount;
  }

  const narration = makeWave(Buffer.concat(waveformParts));
  writeFileSync(resolve(local, 'narration.wav'), narration);
  for (const [language, text] of Object.entries(captions)) {
    writeFileSync(
      resolve(local, `${film}.en-audio.${language}.vtt`),
      alignCaptionTimes(text, timing),
    );
  }
  const digest = createHash('sha256').update(narration).digest('hex');
  writeFileSync(
    resolve(local, 'local-narration.json'),
    `${JSON.stringify(
      {
        file: 'narration.wav',
        sha256: digest,
        frames: totalFrames,
        cuts: timing.slice(1).map((scene) => scene.first),
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(resolve(local, 'alignment.tsv'), `${report.join('\n')}\n`);
}

function main(): void {
  if (process.argv.length !== 4) {
    throw new Error('Usage: align-local-narration.ts <built media dir> <pilot-out/film>');
  }
  alignLocalNarration(process.argv[2]!, process.argv[3]!);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
