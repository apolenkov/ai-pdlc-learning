import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

import {
  COURSE_FILM_VOICES,
  filmHlsNames,
  filmVideo,
  type CourseFilm,
} from './course-film-catalog.ts';
import type { Voice } from './pilot-video-manifest.ts';

// One picture and two voices as HLS (fMP4), cut from the accepted pair of MP4 files by copying the
// streams. The bytes of the container depend on the ffmpeg version, so the checks compare the streams.
const run = promisify(execFile);
const ffmpeg = async (args: string[], cwd?: string): Promise<string> =>
  (await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { cwd })).stdout;
const ffprobe = async (args: string[]): Promise<string> =>
  (await run('ffprobe', ['-v', 'error', ...args], { maxBuffer: 1 << 26 })).stdout.trim();

type Stream = 'v' | 'a';

export const streamDigest = async (file: string, stream: Stream): Promise<string> =>
  (await ffmpeg(['-i', file, '-map', `0:${stream}`, '-c', 'copy', '-f', 'md5', '-'])).trim();

/** Presentation time of the first packet: the AAC priming packet starts below zero. */
export const firstPacketTime = async (file: string, stream: Stream): Promise<number> => {
  const select = ['-select_streams', stream, '-read_intervals', '%+#1'];
  const entries = ['-show_entries', 'packet=pts_time', '-of', 'csv=p=0'];
  const first = Number.parseFloat(await ffprobe([...select, ...entries, file]));
  assert.ok(Number.isFinite(first), `${file}: no ${stream} packet`);
  return first;
};

async function segment(source: string, dir: string, name: string, stream: Stream): Promise<void> {
  await ffmpeg(
    [
      ...['-i', source, '-map', `0:${stream}`, '-c', 'copy', '-map_metadata', '-1'],
      // Without it the muxer moves negative timestamps to zero: the voice starts one priming packet
      // (21 ms) late and a picture with B-frames starts a few frames late.
      ...['-fflags', '+bitexact', '-avoid_negative_ts', 'disabled'],
      ...['-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod'],
      ...['-hls_segment_type', 'fmp4', '-hls_flags', 'single_file'],
      ...['-hls_segment_filename', `${name}.mp4`, `${name}.m3u8`],
    ],
    dir,
  );
}

const duration = async (file: string): Promise<number> =>
  Number.parseFloat(await ffprobe(['-show_entries', 'format=duration', '-of', 'csv=p=0', file]));

/** A few seconds from the middle of the picture, copied without re-encoding. */
async function cutPreview(source: string, output: string): Promise<void> {
  // The card loops 4 s from the middle of the file it gets: half a second to spare.
  const start = Math.max(0, (await duration(source)) / 2 - 2.25);
  await ffmpeg([
    ...['-ss', start.toFixed(3), '-i', source, '-t', '4.5', '-map', '0:v', '-c', 'copy'],
    ...['-map_metadata', '-1', '-fflags', '+bitexact', '-movflags', '+faststart', output],
  ]);
}

/** Peak bit rate of one playlist, from the length and duration of each segment. */
export const peakBitRate = (playlist: string): number => {
  const segments = [...playlist.matchAll(/#EXTINF:([\d.]+),\s*#EXT-X-BYTERANGE:(\d+)@/gu)];
  assert.ok(segments.length > 0, 'HLS playlist has no segments');
  return Math.ceil(
    Math.max(...segments.map(([, seconds, bytes]) => (Number(bytes) * 8) / Number(seconds))),
  );
};

async function pictureFormat(file: string): Promise<{ codec: string; resolution: string }> {
  const entries = ['-show_entries', 'stream=codec_name,profile,level,width,height'];
  // Read by name: ffprobe prints fields in its own order, not in the order they are asked for.
  const output = ['-of', 'default=noprint_wrappers=1', file];
  const lines = await ffprobe(['-select_streams', 'v', ...entries, ...output]);
  const fields = new Map(lines.split('\n').map((line) => [line.split('=')[0], line.split('=')[1]]));
  const [codec, profile, level, width, height] = [
    'codec_name',
    'profile',
    'level',
    'width',
    'height',
  ].map((name) => fields.get(name));
  assert.equal(codec, 'h264', `${file}: picture must be H.264`);
  assert.equal(profile, 'High', `${file}: picture must use the High profile`);
  return {
    codec: `avc1.6400${Number(level).toString(16).padStart(2, '0')}`,
    resolution: `${width}x${height}`,
  };
}

const master = (
  voice: Voice,
  voicePlaylist: string,
  picturePlaylist: string,
  bandwidth: number,
  format: { codec: string; resolution: string },
): string =>
  [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="voice",NAME="${voice}",LANGUAGE="${voice}",DEFAULT=YES,AUTOSELECT=YES,URI="${voicePlaylist}"`,
    `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},CODECS="${format.codec},mp4a.40.2",RESOLUTION=${format.resolution},AUDIO="voice",CLOSED-CAPTIONS=NONE`,
    picturePlaylist,
    '',
  ].join('\n');

export async function packageFilm(
  film: CourseFilm,
  sources: Record<Voice, string>,
  media: string,
): Promise<void> {
  assert.equal(
    await streamDigest(sources.ru, 'v'),
    await streamDigest(sources.en, 'v'),
    `${film.name}: RU and EN pictures differ, the film cannot share one picture`,
  );
  const dir = resolve(media, 'course-films', film.name);
  const { picture, preview, voices } = filmHlsNames(film);
  await cutPreview(sources.ru, resolve(dir, `${preview}.mp4`));
  await segment(sources.ru, dir, picture, 'v');
  for (const voice of COURSE_FILM_VOICES) await segment(sources[voice], dir, voices[voice], 'a');
  const format = await pictureFormat(sources.ru);
  const peak = async (name: string) =>
    peakBitRate(await readFile(resolve(dir, `${name}.m3u8`), 'utf8'));
  for (const voice of COURSE_FILM_VOICES) {
    const bandwidth = (await peak(picture)) + (await peak(voices[voice]));
    await writeFile(
      resolve(media, filmVideo(film, voice)),
      master(voice, `${voices[voice]}.m3u8`, `${picture}.m3u8`, bandwidth, format),
    );
  }
}

/** Every byte range of the playlist lies inside its media file. */
async function checkRanges(dir: string, name: string): Promise<void> {
  const playlist = await readFile(resolve(dir, `${name}.m3u8`), 'utf8');
  const { size } = await stat(resolve(dir, `${name}.mp4`));
  const ranges = [...playlist.matchAll(/BYTERANGE[:=]"?(\d+)@(\d+)/gu)];
  const end = Math.max(...ranges.map(([, length, start]) => Number(length) + Number(start)));
  assert.equal(end, size, `${name}: playlist ranges do not cover the media file`);
  assert.ok(playlist.includes('#EXT-X-ENDLIST'), `${name}: unfinished playlist`);
}

export async function checkPackagedFilm(
  film: CourseFilm,
  sources: Record<Voice, string>,
  media: string,
): Promise<void> {
  const dir = resolve(media, 'course-films', film.name);
  const { picture, preview, voices } = filmHlsNames(film);
  const clip = resolve(dir, `${preview}.mp4`);
  const kinds = await ffprobe(['-show_entries', 'stream=codec_type', '-of', 'csv=p=0', clip]);
  assert.equal(kinds, 'video', `${preview}: the map preview must be a silent picture`);
  const seconds = await duration(clip);
  assert.ok(seconds > 0 && seconds < 20, `${preview}: preview lasts ${seconds} s`);
  const same = async (source: string, name: string, stream: Stream) => {
    const output = resolve(dir, `${name}.mp4`);
    await checkRanges(dir, name);
    assert.equal(
      await streamDigest(output, stream),
      await streamDigest(source, stream),
      `${name}: stream differs from ${source}`,
    );
    const drift = (await firstPacketTime(output, stream)) - (await firstPacketTime(source, stream));
    assert.ok(Math.abs(drift) < 0.001, `${name}: starts ${drift} s away from ${source}`);
  };
  for (const voice of COURSE_FILM_VOICES) {
    await same(sources[voice], picture, 'v');
    await same(sources[voice], voices[voice], 'a');
    const playlist = await readFile(resolve(media, filmVideo(film, voice)), 'utf8');
    for (const name of [picture, voices[voice]])
      assert.ok(
        playlist.includes(`${name}.m3u8`),
        `${film.name}: ${voice} playlist misses ${name}`,
      );
  }
}
