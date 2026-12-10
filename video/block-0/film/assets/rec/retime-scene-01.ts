import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import {
  buildFilterGraph,
  extractPoster,
  probeDuration,
  runFfmpeg,
  type Segment,
} from '../../../../block-0a/film/assets/rec/retime-engine.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REC = dirname(fileURLToPath(import.meta.url));
const FPS = 30;
type Click = { t: number; x: number; y: number; label?: string };
type ThreeClicks = [Click, Click, Click];
type SceneTimes = { first: number; typed: number; error: number; swap: number };

function parseClicks(json: string): Click[] {
  const value: unknown = JSON.parse(json);
  if (
    !Array.isArray(value) ||
    !value.every(
      (click: unknown): click is Click =>
        typeof click === 'object' &&
        click !== null &&
        't' in click &&
        typeof click.t === 'number' &&
        'x' in click &&
        typeof click.x === 'number' &&
        'y' in click &&
        typeof click.y === 'number' &&
        (!('label' in click) || typeof click.label === 'string'),
    )
  ) {
    throw new Error('Click data must be an array of timed x/y positions');
  }
  return value;
}

function validateThreeClicks(clicks: Click[]): ThreeClicks {
  const first = clicks[0];
  const field = clicks[1];
  const error = clicks[2];
  if (
    clicks.length !== 3 ||
    !first ||
    !field ||
    !error ||
    !clicks.every((click) => 0 <= click.x && click.x <= 1920 && 0 <= click.y && click.y <= 1080)
  ) {
    throw new Error('Expected three clicks inside the 1920x1080 capture');
  }
  return [first, field, error];
}

export function planScene(
  times: SceneTimes,
  clicks: Click[],
): { segments: Segment[]; clicks: Click[]; duration: number; fieldAt: number } {
  const [firstClick, fieldClick, errorClick] = validateThreeClicks(clicks);
  if (!(
    firstClick.t < 5.2 &&
    5.2 < fieldClick.t &&
    fieldClick.t < 9.2 &&
    9.2 < 9.6 &&
    9.6 < 10.45 &&
    10.45 < 10.85 &&
    10.85 < 11.6 &&
    11.6 < errorClick.t &&
    errorClick.t < 16
  )) {
    throw new Error('Capture changed: recheck the explicit idle cuts');
  }

  const typing: [[number, number], [number, number], [number, number]] = [
    [fieldClick.t, 9.2],
    [9.6, 10.45],
    [10.85, 11.6],
  ];
  const fieldAt = times.typed - typing.reduce((total, [start, end]) => total + end - start, 0);
  const duration = Math.ceil((times.swap + 0.55) * FPS) / FPS;
  const segments: Segment[] = [];
  let cursor = 0;
  const add = (start: number, end: number, sceneEnd: number) => {
    const hold = sceneEnd - cursor - (end - start);
    if (end <= start || hold < -1e-6)
      throw new Error(`Cannot fit ${start}..${end} at 1x by scene time ${sceneEnd}`);
    segments.push({ start, end, factor: 1, hold: Math.max(0, hold) });
    cursor = sceneEnd;
  };

  add(firstClick.t - times.first, firstClick.t, times.first);
  add(firstClick.t, 5.2, fieldAt);
  for (const [start, end] of typing.slice(0, -1)) add(start, end, cursor + end - start);
  const [lastStart, lastEnd] = typing[2];
  add(lastStart, lastEnd, times.error);
  add(errorClick.t, 16, duration);

  const mappedClicks = [
    { ...firstClick, t: Number(times.first.toFixed(6)) },
    { ...fieldClick, t: Number(fieldAt.toFixed(6)) },
    { ...errorClick, t: Number(times.error.toFixed(6)) },
  ];
  if (
    times.first < 1.3 ||
    fieldAt - times.first < 1.4 ||
    times.error - times.typed < 1 ||
    times.swap - (times.error + 16 - errorClick.t) < 1.5
  ) {
    throw new Error('Scene anchors no longer satisfy cursor, typing, and swap timing checks');
  }
  if (
    Math.abs(
      segments.reduce((sum, segment) => sum + segment.end - segment.start + segment.hold, 0) -
        duration,
    ) >= 1e-6
  ) {
    throw new Error('Planned segment duration differs from scene duration');
  }
  return { segments, clicks: mappedClicks, duration, fieldAt };
}

function sceneTimes(): SceneTimes {
  const context: {
    window: {
      Kit?: {
        timeOf: (alignment: unknown, phrase: string, occurrence?: number) => number;
        endOf: (alignment: unknown, phrase: string, occurrence?: number) => number;
      };
    };
  } = { window: {} };
  runInNewContext(readFileSync(join(ROOT, 'kit/kit.js'), 'utf8'), context);
  const alignment = JSON.parse(
    readFileSync(join(ROOT, 'assets/vo/scene-1.alignment.json'), 'utf8'),
  ) as unknown;
  const kit = context.window.Kit;
  if (!kit) throw new Error('kit.js did not register window.Kit');
  return {
    first: Math.max(1.5, kit.timeOf(alignment, 'рассчитал') - 0.3),
    typed: kit.endOf(alignment, 'ввёл неверный срок'),
    error: kit.timeOf(alignment, 'ошибку'),
    swap: kit.timeOf(alignment, 'Просьба') - 0.5,
  };
}

function main(): void {
  const times = sceneTimes();
  const clicks = parseClicks(readFileSync(join(REC, 'scene-01-calc.nocursor.clicks.json'), 'utf8'));
  const plan = planScene(times, clicks);
  console.log(`data-start=0 data-duration=${plan.duration.toFixed(6)} (30 fps; hold, speed=1x)`);
  console.log('clicks (derivative time):', JSON.stringify(plan.clicks, undefined, 2));
  console.log('anchors (scene time):', JSON.stringify(times));
  console.log('segments (source start, source end, hold):', JSON.stringify(plan.segments));
  if (!process.argv.includes('--write')) {
    console.log('PLAN ONLY; no MP4 encoded. Use --write under the owner LANE.');
    return;
  }

  const output = join(REC, 'scene-01-calc.retimed.mp4');
  const filters =
    buildFilterGraph(plan.segments, { time: 6, factor: 6, hold: 6 }).replace(/\[v\]$/, '[joined]') +
    `;[joined]fps=${FPS},tpad=stop_mode=clone:stop_duration=1,trim=duration=${plan.duration.toFixed(6)}[v]`;
  runFfmpeg([
    '-i',
    join(REC, 'scene-01-calc.nocursor.mp4'),
    '-filter_complex',
    filters,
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
    String(FPS),
    '-an',
    output,
  ]);
  const poster = join(REC, 'scene-01-calc.retimed.first.png');
  extractPoster(output, poster);
  const actual = probeDuration(output);
  if (Math.abs(actual - plan.duration) > 1 / FPS)
    throw new Error(`encoded duration ${actual} differs from plan ${plan.duration}`);
  console.log(`Encoded duration=${actual.toFixed(6)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
