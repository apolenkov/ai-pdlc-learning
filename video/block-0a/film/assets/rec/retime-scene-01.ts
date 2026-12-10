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
  'scene-01-create': [
    'scene-01-create.mp4',
    0,
    6,
    [
      [1.66, 6.45],
      [2.4, 7.2],
      [3.1, 7.9],
      [4.4, 8.51, { start: 3.45, end: 4.3 }],
    ],
  ],
  'scene-01-preview': ['scene-01-preview.mp4', 0, 4.4, [[1.3, 12.72]]],
};

export function getPlan(name: string) {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  return planTimeline(spec[1], spec[2], spec[3], 'hold');
}

function build(name: string, write: boolean): void {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  const source = spec[0];
  const anchors = spec[3];
  const segments = getPlan(name);
  const total = timelineDuration(segments);
  const firstAnchor = anchors[0];
  if (!firstAnchor) throw new Error(`recording ${name} has no anchors`);
  const dataStart = firstAnchor[1] - derivedTime(segments, firstAnchor[0]);
  const video = join(REC, `${name}.v3.retimed.mp4`);
  const poster = join(REC, `${name}.v3.retimed.first.png`);

  if (write) {
    renderVideo(join(REC, source), video, segments);
    extractPoster(video, poster);
    const actual = probeDuration(video);
    if (Math.abs(actual - total) > 1 / 30)
      throw new Error(`encoded duration ${actual} differs from plan ${total}`);
  }

  let clicks: Click[] = [];
  try {
    clicks = parseClicks(readFileSync(join(REC, `${name}.clicks.json`), 'utf8'));
  } catch (error) {
    if (!isMissingFileError(error)) throw error;
  }
  const mappedClicks = clicks.map((click) => ({
    ...click,
    t: Number(derivedTime(segments, click.t).toFixed(2)),
  }));
  console.log(
    `${name}: data-start=${dataStart.toFixed(2)} duration=${total.toFixed(2)} (plan ${total.toFixed(2)})`,
  );
  console.log('  clicks:', JSON.stringify(mappedClicks, undefined, 2));
  console.log(
    '  scene anchors:',
    JSON.stringify(
      anchors.map(([time]) => [time, Number((derivedTime(segments, time) + dataStart).toFixed(2))]),
    ),
  );
  if (!write) console.log('PLAN ONLY; no MP4 encoded. Use --write for media encoding.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const names = args.filter((arg) => arg !== '--write');
  for (const name of names.length > 0 ? names : Object.keys(SPECS)) build(name, write);
}
