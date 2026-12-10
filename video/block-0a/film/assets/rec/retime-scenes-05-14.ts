import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  derivedTime,
  extractPoster,
  isMissingFileError,
  parseClicks,
  planTimeline,
  probeDuration,
  renderVideo,
  timelineDuration,
  type Anchor,
  type Click,
} from './retime-engine.ts';

const REC = dirname(fileURLToPath(import.meta.url));
const SPECS: Record<string, [string, number, number, Anchor[]]> = {
  'scene-05-ignore': [
    'scene-05-ignore.mp4',
    1,
    15.9,
    [
      [1.8, 4],
      [5.44, 7.5],
      [7.65, 11.3],
      [8.92, 12.5],
      [11.26, 13.9],
      [15.62, 16],
    ],
  ],
  'scene-06-branch': [
    'scene-06-branch.mp4',
    0,
    15,
    [
      [1.13, 5.7],
      [2.76, 7.35],
      [3.95, 9.8],
      [5.68, 12.9],
      [5.85, 13.5],
      [7.72, 15.4],
      [11.46, 16.2],
      [14.12, 17],
    ],
  ],
  'scene-07-merge': [
    'scene-07-merge.mp4',
    0,
    4.5,
    [
      [0.9, 9.8],
      [2.55, 14.3],
      [2.85, 14.6],
    ],
  ],
  'scene-09-push': [
    'scene-09-push.mp4',
    0,
    11.3,
    [
      [1.14, 8.1],
      [1.4, 9.7],
      [3.18, 11.4],
      [5.48, 12],
      [8.84, 13],
      [11.2, 14.9],
    ],
  ],
  'scene-09-gitlab-branch': [
    'scene-09-gitlab-branch.mp4',
    4.6,
    9,
    [
      [5.4, 20.6],
      [6.24, 21.4],
      [8, 22.3],
    ],
  ],
  'scene-10-new-mr': [
    'scene-10-new-mr.mp4',
    6,
    18.75,
    [
      [6.9, 9.2],
      [11.07, 14.6],
      [12.06, 15.4],
      [14.01, 17.3],
      [17.25, 18.9],
    ],
  ],
  'scene-11-comment': [
    'scene-11-comment.mp4',
    5.4,
    9.9,
    [
      [6.2, 4.8],
      [7.3, 5.9],
      [7.7, 7.1, 'slow'],
      [8.77, 11.4],
    ],
  ],
  'scene-12-fix': [
    'scene-12-fix.mp4',
    0,
    13.6,
    [
      [1.3, 4],
      [1.7, 5.2],
      [2.25, 6.6, 'slow'],
      [3.96, 9.9],
      [6.83, 10.4],
      [10.66, 11.3],
      [13.19, 12.2],
    ],
  ],
  'scene-12-mr-updated': [
    'scene-12-mr-updated.mp4',
    0,
    8.6,
    [
      [1.02, 17.4],
      [4.08, 18.7],
      [7.75, 19.55],
    ],
  ],
  'scene-13-merge': [
    'scene-13-merge.mp4',
    0.3,
    15.6,
    [
      [2.63, 10.1],
      [6.8, 11.9],
      [9.6, 12.4],
      [11.11, 13.4],
      [14.47, 14.6],
      [14.9, 15],
    ],
  ],
  'scene-14-pull': ['scene-14-pull.mp4', 7, 15.56, [[8.19, 6.9]]],
};

export function sceneNames(): string[] {
  return Object.keys(SPECS);
}

export function getPlan(name: string) {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  return planTimeline(spec[1], spec[2], spec[3], 'slow-or-cut');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function build(name: string): void {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  const [source, recordingStart, recordingEnd, anchors] = spec;
  const segments = getPlan(name);
  const expectedDuration = timelineDuration(segments);
  const firstAnchor = anchors[0];
  if (!firstAnchor) throw new Error(`recording ${name} has no anchors`);
  const dataStart = firstAnchor[1] - derivedTime(segments, firstAnchor[0]);
  const input = join(REC, source);
  const output = join(REC, `${name}.retimed.mp4`);
  const poster = join(REC, `${name}.retimed.first.png`);

  for (let index = 0; index < anchors.length - 1; index += 1) {
    const current = anchors[index];
    const next = anchors[index + 1];
    if (!current || !next) throw new Error(`recording ${name} has a missing anchor`);
    const recordingSpan = next[0] - current[0];
    const sceneSpan = next[1] - current[1];
    if (sceneSpan < recordingSpan - 0.05) {
      console.warn(
        `CUT ${name}: recording ${current[0]}-${next[0]} (${recordingSpan.toFixed(2)}s) is shortened to ${sceneSpan.toFixed(2)}s`,
      );
    }
  }

  renderVideo(input, output, segments);
  extractPoster(output, poster);
  const actualDuration = probeDuration(output);
  if (Math.abs(actualDuration - expectedDuration) > 1 / 30) {
    throw new Error(`encoded duration ${actualDuration} differs from plan ${expectedDuration}`);
  }

  const clickPath = join(REC, `${name}.clicks.json`);
  let clicks: Click[] = [];
  try {
    clicks = parseClicks(readFileSync(clickPath, 'utf8'));
  } catch (error) {
    if (!isMissingFileError(error)) throw error;
  }
  const mappedClicks = clicks
    .filter((click) => recordingStart - 1e-6 <= click.t && click.t <= recordingEnd + 1e-6)
    .map((click) => {
      const time = derivedTime(segments, click.t);
      return { ...click, t: round(time), scene: round(time + dataStart) };
    });

  console.log(
    `${name}: data-start=${round(dataStart)} duration=${actualDuration.toFixed(2)} (plan ${expectedDuration.toFixed(2)})`,
  );
  console.log('  clicks:', JSON.stringify(mappedClicks, undefined, 2));
  console.log(
    '  scene anchors:',
    JSON.stringify(anchors.map(([time]) => [time, round(derivedTime(segments, time) + dataStart)])),
  );
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (entryPath === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2);
  for (const name of names.length > 0 ? names : Object.keys(SPECS)) build(name);
}
