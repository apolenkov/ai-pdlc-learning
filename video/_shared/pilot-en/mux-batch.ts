#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 48_000;
const CUE = /^(\d+):(\d+):(\d+)\.(\d{3}) --> (\d+):(\d+):(\d+)\.(\d{3})/gmu;

export interface Scene {
  titleStart: number;
  start: number;
  frames: number;
  ru: [number, number];
  en?: [number, number];
}

export interface Chapter {
  start: number;
  titleStart: number;
  speechStart: number;
  end: number;
}

interface Timeline {
  fps: number;
  frames: number;
  scenes: Scene[];
  chapterLeadFrames?: number;
}

interface Manifest {
  file: string;
  sha256: string;
  localized?: { en?: { video?: { file: string; sha256: string } } };
}

interface JobContext {
  source: string;
  media: string;
  output: string;
  film: string;
  localMedia: string;
  timelineSource: string;
  timeline: Timeline;
  editions: Array<['ru' | 'en', { file: string; sha256: string }]>;
  local: { file: string; sha256: string } | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFrameRange(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && isNumber(value[0]) && isNumber(value[1]);
}

function isScene(value: unknown): value is Scene {
  return (
    isRecord(value) &&
    isNumber(value.titleStart) &&
    isNumber(value.start) &&
    isNumber(value.frames) &&
    isFrameRange(value.ru) &&
    (value.en === undefined || isFrameRange(value.en))
  );
}

function isTimeline(value: unknown): value is Timeline {
  return (
    isRecord(value) &&
    isNumber(value.fps) &&
    isNumber(value.frames) &&
    Array.isArray(value.scenes) &&
    value.scenes.every(isScene) &&
    (value.chapterLeadFrames === undefined || isNumber(value.chapterLeadFrames))
  );
}

function isAudioEdition(value: unknown): value is { file: string; sha256: string } {
  return isRecord(value) && typeof value.file === 'string' && typeof value.sha256 === 'string';
}

function isManifest(value: unknown): value is Manifest {
  if (!isRecord(value) || typeof value.file !== 'string' || typeof value.sha256 !== 'string')
    return false;
  const localized = value['localized'];
  if (localized === undefined) return true;
  if (!isRecord(localized)) return false;
  const english = localized['en'];
  if (english === undefined) return true;
  if (!isRecord(english)) return false;
  const video = english['video'];
  return video === undefined || isAudioEdition(video);
}

function isChapters(value: unknown): value is Chapter[] {
  return (
    Array.isArray(value) &&
    value.every(
      (chapter) =>
        isRecord(chapter) &&
        isNumber(chapter.start) &&
        isNumber(chapter.titleStart) &&
        isNumber(chapter.speechStart) &&
        isNumber(chapter.end),
    )
  );
}

function isMissingFile(error: unknown): boolean {
  return isRecord(error) && error.code === 'ENOENT';
}

export function normalizeFfmpegOutput(
  result: Buffer | string | null,
  capture: boolean,
): Buffer | undefined {
  if (!capture) return undefined;
  if (!Buffer.isBuffer(result)) throw new Error('ffmpeg did not return captured output');
  return result;
}

function ffmpeg(args: Array<string | number>, capture: true): Buffer;
function ffmpeg(args: Array<string | number>, capture?: false): void;
function ffmpeg(args: Array<string | number>, capture = false): Buffer | void {
  const result = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...args.map(String)], {
    encoding: capture ? 'buffer' : 'utf8',
    maxBuffer: 1024 * 1024 * 1024,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'inherit', 'inherit'],
  });
  if (!capture) return;
  return normalizeFfmpegOutput(result, capture);
}

async function checksum(path: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

function milliseconds(groups: string[]): number {
  if (groups.length !== 4) throw new Error('VTT timestamp must have four components');
  const hours = Number(groups[0]);
  const minutes = Number(groups[1]);
  const seconds = Number(groups[2]);
  const millis = Number(groups[3]);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

export function timestamp(value: number): string {
  const totalMillis = Math.round(value);
  const totalSeconds = Math.floor(totalMillis / 1000);
  const millis = totalMillis - totalSeconds * 1000;
  const seconds = ((totalSeconds % 60) + 60) % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = ((totalMinutes % 60) + 60) % 60;
  const hours = Math.floor(totalMinutes / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function captionTiming(
  source: string,
  scenes: Scene[],
  voice: 'ru' | 'en',
  fps: number,
): string {
  CUE.lastIndex = 0;
  return source.replace(CUE, (...args: unknown[]) => {
    const match = String(args[0]);
    const groups = args.slice(1, 9).map(String);
    const start = milliseconds(groups.slice(0, 4));
    const end = milliseconds(groups.slice(4, 8));
    for (const scene of scenes) {
      const range = voice === 'ru' ? scene.ru : scene.en;
      if (!range) throw new Error(`English audio timeline is missing at frame ${scene.start}`);
      const [first, last] = range;
      if (1000 * first <= start * fps && start * fps < 1000 * last && end * fps <= 1000 * last) {
        const offset = ((scene.start - first) * 1000) / fps;
        return `${timestamp(start + offset)} --> ${timestamp(end + offset)}`;
      }
    }
    throw new Error(`Caption crosses a scene boundary on ${voice}: ${match}`);
  });
}

export function remapChapters(
  chapters: Chapter[],
  scenes: Scene[],
  fps: number,
  leadFrames = 0,
): void {
  for (const chapter of chapters) {
    const sourceStart = Math.round(chapter.start * fps);
    const start = Math.max(0, sourceStart - leadFrames);
    const end = Math.round(chapter.end * fps) - leadFrames;
    const first = scenes.find((scene) => scene.ru[0] === start);
    const last = scenes.find((scene) => scene.ru[1] === end);
    const following = scenes.find((scene) => scene.ru[0] === end);
    if (!first || !last)
      throw new Error(`Chapter boundaries do not match a scene at ${start}..${end}`);
    const speechOffset = Math.round(chapter.speechStart * fps) - sourceStart;
    chapter.start = first.titleStart / fps;
    chapter.titleStart = first.titleStart / fps;
    chapter.speechStart = (first.start + speechOffset) / fps;
    chapter.end = (following?.titleStart ?? last.start + last.frames) / fps;
  }
}

async function loadJob(args: string[]): Promise<JobContext> {
  if (args.length !== 4) {
    throw new Error(
      'Usage: node mux-batch.ts <film source dir> <built media dir> <pilot-timeline.json> <pilot-out/film>',
    );
  }
  const [source, media, timelineFile, output] = args;
  if (!source || !media || !timelineFile || !output)
    throw new Error('All four input paths are required');
  const film = basename(source);
  const { source: timelineSource, timeline } = await readTimeline(timelineFile);
  const manifest = await readManifest(source, film);
  const localMedia = join(output, 'en-synthesis');
  const local = await readLocalNarration(localMedia, film);
  const editions = audioEditions(manifest, local, timeline.scenes, film);
  return { source, media, output, film, localMedia, timelineSource, timeline, editions, local };
}

async function readTimeline(path: string): Promise<{ source: string; timeline: Timeline }> {
  const source = await readFile(path, 'utf8');
  const value: unknown = JSON.parse(source);
  if (!isTimeline(value)) throw new Error('Invalid pilot timeline');
  if (!Number.isInteger(value.fps) || value.fps <= 0 || RATE % value.fps !== 0)
    throw new Error(`Unsupported frame rate: ${value.fps}`);
  if (!Number.isInteger(value.frames) || value.frames <= 0 || value.scenes.length === 0)
    throw new Error('Timeline must contain scenes and a positive frame count');
  return { source, timeline: value };
}

async function readManifest(source: string, film: string): Promise<Manifest> {
  const value: unknown = JSON.parse(await readFile(join(source, 'video-manifest.json'), 'utf8'));
  if (!isManifest(value)) throw new Error(`Invalid video manifest: ${film}`);
  return value;
}

async function readLocalNarration(
  localMedia: string,
  film: string,
): Promise<{ file: string; sha256: string } | undefined> {
  try {
    const value: unknown = JSON.parse(
      await readFile(join(localMedia, 'local-narration.json'), 'utf8'),
    );
    if (!isAudioEdition(value)) throw new Error(`Invalid local narration manifest: ${film}`);
    return value;
  } catch (error) {
    if (isMissingFile(error)) return undefined;
    throw error;
  }
}

function audioEditions(
  manifest: Manifest,
  local: { file: string; sha256: string } | undefined,
  scenes: Scene[],
  film: string,
): Array<['ru' | 'en', { file: string; sha256: string }]> {
  const english = local ?? manifest.localized?.en?.video;
  if (scenes.some((scene) => Boolean(scene.en) !== Boolean(english)))
    throw new Error(`English audio timeline and source manifest disagree: ${film}`);
  const editions: Array<['ru' | 'en', { file: string; sha256: string }]> = [['ru', manifest]];
  if (english) editions.push(['en', english]);
  return editions;
}

async function buildEdition(
  job: JobContext,
  voice: 'ru' | 'en',
  edition: { file: string; sha256: string },
): Promise<string> {
  const inputDir = job.local && voice === 'en' ? job.localMedia : job.media;
  const audio = join(inputDir, edition.file);
  if ((await checksum(audio)) !== edition.sha256)
    throw new Error(`Source digest mismatch: ${audio}`);
  const finalScene = job.timeline.scenes.at(-1);
  const range = finalScene?.[voice];
  if (!range) throw new Error(`Final scene is missing the ${voice} source range`);
  const bytesPerFrame = 2 * (RATE / job.timeline.fps);
  const raw = ffmpeg(
    [
      '-i',
      audio,
      '-map',
      '0:a:0',
      '-ac',
      1,
      '-ar',
      RATE,
      '-af',
      `atrim=end_sample=${(range[1] * RATE) / job.timeline.fps}`,
      '-f',
      's16le',
      '-',
    ],
    true,
  );
  const expectedBytes = range[1] * bytesPerFrame;
  const pcmBytes =
    raw.length === expectedBytes - 2 ? Buffer.concat([raw, Buffer.from([0, 0])]) : raw;
  if (pcmBytes.length !== expectedBytes) throw new Error(`Unexpected decoded duration: ${audio}`);
  const destination = remapPcm(pcmBytes, job.timeline, voice, bytesPerFrame);
  const pcm = join(job.output, `${voice}-retimed.pcm`);
  await writeFile(pcm, destination);
  const mp4 = join(job.output, `${job.film}.${voice}.mp4`);
  ffmpeg([
    '-y',
    '-i',
    join(job.output, 'picture.mp4'),
    '-f',
    's16le',
    '-ar',
    RATE,
    '-ac',
    1,
    '-i',
    pcm,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    mp4,
  ]);
  await unlink(pcm);
  await writeCaptions(job, voice, inputDir);
  return `${await checksum(mp4)}  ${basename(mp4)}`;
}

function remapPcm(
  raw: Buffer,
  timeline: Timeline,
  voice: 'ru' | 'en',
  bytesPerFrame: number,
): Buffer {
  const destination = Buffer.alloc(timeline.frames * bytesPerFrame);
  for (const scene of timeline.scenes) {
    const range = scene[voice];
    if (!range) throw new Error(`Scene at frame ${scene.start} is missing ${voice} audio`);
    raw.copy(
      destination,
      scene.start * bytesPerFrame,
      range[0] * bytesPerFrame,
      range[1] * bytesPerFrame,
    );
  }
  return destination;
}

async function writeCaptions(job: JobContext, voice: 'ru' | 'en', inputDir: string): Promise<void> {
  for (const language of ['ru', 'en', 'he'] as const) {
    const suffix = voice === 'ru' && language === 'ru' ? '' : `.${voice}-audio.${language}`;
    const original = await readFile(join(inputDir, `${job.film}${suffix}.vtt`), 'utf8');
    await writeFile(
      join(job.output, 'tracks', `${voice}-audio.${language}.vtt`),
      captionTiming(original, job.timeline.scenes, voice, job.timeline.fps),
    );
  }
}

async function writeChapters(job: JobContext): Promise<void> {
  for (const language of ['en', 'he'] as const) {
    const path = join(job.source, `${job.film}.chapters.${language}.json`);
    const chapterValue: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (!isChapters(chapterValue)) throw new Error(`Invalid chapter list: ${path}`);
    remapChapters(
      chapterValue,
      job.timeline.scenes,
      job.timeline.fps,
      job.timeline.chapterLeadFrames ?? 0,
    );
    await writeFile(
      join(job.output, `chapters.${language}.json`),
      `${JSON.stringify(chapterValue)}\n`,
    );
  }
}

async function main(args: string[]): Promise<void> {
  const job = await loadJob(args);
  await mkdir(join(job.output, 'tracks'), { recursive: true });
  await writeFile(join(job.output, 'pilot-timeline.json'), job.timelineSource);
  const sums: string[] = [];
  for (const [voice, edition] of job.editions) sums.push(await buildEdition(job, voice, edition));
  await writeChapters(job);
  const result = `${sums.join('\n')}\n`;
  await writeFile(join(job.output, 'SHA256SUMS'), result);
  process.stdout.write(result);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (invokedPath === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
