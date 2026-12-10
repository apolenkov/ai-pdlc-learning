import { execFileSync } from 'node:child_process';

export type Cut = { start: number; end: number };
export type Anchor = [number, number, ('slow' | Cut)?];
export type Segment = { start: number; end: number; factor: number; hold: number };
export type FitMode = 'hold' | 'slow-or-cut';
export type Click = { t: number; x: number; y: number; label?: string };
export type FilterPrecision = { time: number; factor: number; hold: number };

function validateTimelineInput(
  recordingStart: number,
  recordingEnd: number,
  anchors: Anchor[],
): { first: Anchor; last: Anchor } {
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (!first || !last) throw new Error('at least one anchor is required');
  if (!(recordingStart <= first[0] && last[0] <= recordingEnd)) {
    throw new Error('anchors must fit inside the recording interval');
  }
  return { first, last };
}

function holdForTimeDelta(sceneSpan: number, recordingSpan: number): number {
  const difference = sceneSpan - recordingSpan;
  return Math.abs(difference) < 0.05 ? 0 : Math.max(0, difference);
}

function intervalFactor(
  fitMode: FitMode,
  mode: 'hold' | 'slow',
  sceneSpan: number,
  recordingSpan: number,
): number {
  if (
    Math.abs(sceneSpan - recordingSpan) < 0.05 ||
    fitMode !== 'slow-or-cut' ||
    mode !== 'slow' ||
    sceneSpan <= recordingSpan
  ) {
    return 1;
  }
  return sceneSpan / recordingSpan;
}

export function parseClicks(serialized: string): Click[] {
  const data: unknown = JSON.parse(serialized);
  if (!Array.isArray(data)) throw new Error('click data must be an array');
  return data.map((item: unknown): Click => {
    if (!isClick(item)) throw new Error('each click must contain numeric t, x, and y values');
    return item;
  });
}

function isClick(value: unknown): value is Click {
  return (
    typeof value === 'object' &&
    value !== null &&
    't' in value &&
    typeof value.t === 'number' &&
    'x' in value &&
    typeof value.x === 'number' &&
    'y' in value &&
    typeof value.y === 'number' &&
    (!('label' in value) || typeof value.label === 'string')
  );
}

export function isMissingFileError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

export function planTimeline(
  recordingStart: number,
  recordingEnd: number,
  anchors: Anchor[],
  fitMode: FitMode,
): Segment[] {
  const { first, last } = validateTimelineInput(recordingStart, recordingEnd, anchors);

  const segments: Segment[] = [];
  segments.push({ start: recordingStart, end: first[0], factor: 1, hold: 0 });

  for (let index = 0; index < anchors.length - 1; index += 1) {
    const current = anchors[index];
    const next = anchors[index + 1];
    if (!current || !next) throw new Error('anchor pair is missing');
    const recordingSpan = next[0] - current[0];
    const sceneSpan = next[1] - current[1];
    if (recordingSpan <= 0 || sceneSpan <= 0) {
      throw new Error(`anchor time must increase: ${current[0]} -> ${next[0]}`);
    }

    const cut = typeof next[2] === 'object' ? next[2] : undefined;
    const mode = next[2] === 'slow' ? 'slow' : 'hold';
    const effectiveRecordingSpan = recordingSpan - (cut ? cut.end - cut.start : 0);

    if (cut) {
      if (cut.start < current[0] || cut.end > next[0] || cut.end <= cut.start) {
        throw new Error(`invalid explicit cut ${cut.start}..${cut.end}`);
      }
      if (sceneSpan < effectiveRecordingSpan - 0.05) {
        throw new Error(`interval ${current[0]}-${next[0]} is longer than the scene after the cut`);
      }
      segments.push({ start: current[0], end: cut.start, factor: 1, hold: 0 });
      segments.push({
        start: cut.end,
        end: next[0],
        factor: 1,
        hold: holdForTimeDelta(sceneSpan, effectiveRecordingSpan),
      });
      continue;
    }

    if (sceneSpan < recordingSpan - 0.05) {
      if (fitMode === 'hold') {
        throw new Error(`recording interval ${current[0]}-${next[0]} is longer than the scene`);
      }
      const firstPart = sceneSpan * 0.55;
      segments.push({ start: current[0], end: current[0] + firstPart, factor: 1, hold: 0 });
      segments.push({ start: next[0] - (sceneSpan - firstPart), end: next[0], factor: 1, hold: 0 });
      continue;
    }

    const factor = intervalFactor(fitMode, mode, sceneSpan, recordingSpan);
    segments.push({
      start: current[0],
      end: next[0],
      factor,
      hold: factor === 1 ? holdForTimeDelta(sceneSpan, recordingSpan) : 0,
    });
  }

  segments.push({ start: last[0], end: recordingEnd, factor: 1, hold: 0 });
  return segments.filter((segment) => segment.end - segment.start > 0.02);
}

export function timelineStarts(segments: Segment[]): { starts: number[]; duration: number } {
  const starts: number[] = [];
  let duration = 0;
  for (const segment of segments) {
    starts.push(duration);
    duration += (segment.end - segment.start) * segment.factor + segment.hold;
  }
  return { starts, duration };
}

export function timelineDuration(segments: Segment[]): number {
  return timelineStarts(segments).duration;
}

export function derivedTime(segments: Segment[], recordingTime: number): number {
  const { starts } = timelineStarts(segments);
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    const start = starts[index];
    if (
      segment &&
      start !== undefined &&
      segment.start - 1e-6 <= recordingTime &&
      recordingTime <= segment.end + 1e-6
    ) {
      return start + (recordingTime - segment.start) * segment.factor;
    }
  }
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const start = starts[index];
    if (segment && start !== undefined && recordingTime < segment.start) return start;
  }
  return starts.at(-1) ?? 0;
}
export function buildFilterGraph(
  segments: Segment[],
  precision: FilterPrecision = { time: 3, factor: 4, hold: 3 },
): string {
  if (segments.length === 0) throw new Error('at least one segment is required');
  const filters = segments.map((segment, index) => {
    let filter =
      `[0:v]fps=30,trim=start=${segment.start.toFixed(precision.time)}:end=${segment.end.toFixed(precision.time)},` +
      `setpts=(PTS-STARTPTS)*${segment.factor.toFixed(precision.factor)}`;
    if (segment.hold > 0)
      filter += `,tpad=stop_mode=clone:stop_duration=${segment.hold.toFixed(precision.hold)}`;
    return `${filter}[v${index}]`;
  });
  const inputs = segments.map((_, index) => `[v${index}]`).join('');
  filters.push(`${inputs}concat=n=${segments.length}:v=1:a=0[v]`);
  return filters.join(';');
}

export function buildFreezeFilter(at: number, holdSeconds: number): string {
  const loops = Math.round(holdSeconds * 30) - 1;
  if (
    !Number.isFinite(at) ||
    at < 0 ||
    !Number.isFinite(holdSeconds) ||
    holdSeconds <= 0 ||
    loops < 0
  ) {
    throw new Error('freeze position and duration must be positive numbers');
  }
  return (
    `[0:v]fps=30,split=3[a][f][b];` +
    `[a]trim=0:${at},setpts=PTS-STARTPTS[a1];` +
    `[f]trim=start=${at}:end=${at + 0.034},setpts=PTS-STARTPTS,loop=loop=${loops}:size=1:start=0[f1];` +
    `[b]trim=start=${at},setpts=PTS-STARTPTS[b1];` +
    '[a1][f1][b1]concat=n=3:v=1:a=0[v]'
  );
}

export function renderVideo(input: string, output: string, segments: Segment[]): void {
  const filter = buildFilterGraph(segments);
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-filter_complex',
      filter,
      '-map',
      '[v]',
      '-c:v',
      'libx264',
      '-crf',
      '14',
      '-preset',
      'medium',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-an',
      output,
    ],
    { stdio: 'inherit' },
  );
}

export function runFfmpeg(args: string[]): void {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

export function extractPoster(video: string, poster: string): void {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', video, '-frames:v', '1', poster], {
    stdio: 'inherit',
  });
}

export function extractPosterAtTime(video: string, time: number, poster: string): void {
  if (!Number.isFinite(time) || time < 0) throw new Error('poster time must be nonnegative');
  execFileSync(
    'ffmpeg',
    ['-loglevel', 'error', '-y', '-ss', time.toFixed(6), '-i', video, '-frames:v', '1', poster],
    { stdio: 'inherit' },
  );
}

export function probeDuration(video: string): number {
  const result = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video],
    { encoding: 'utf8' },
  );
  return Number.parseFloat(result.trim());
}
