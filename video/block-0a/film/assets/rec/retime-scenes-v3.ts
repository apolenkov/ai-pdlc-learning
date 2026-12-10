import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  derivedTime,
  extractPoster,
  extractPosterAtTime,
  isMissingFileError,
  parseClicks,
  planTimeline,
  probeDuration,
  renderVideo,
  timelineDuration,
  type Anchor,
  type Click,
  type FitMode,
} from './retime-engine.ts';

const REC = dirname(fileURLToPath(import.meta.url));
type Spec = {
  source: string;
  outputName?: string;
  recordingStart: number;
  recordingEnd: number;
  anchors: Anchor[] | (() => Anchor[]);
  mode: FitMode;
  suffix: string;
  tail?: number;
  clicks?: Click[];
  posterFrame?: { source: string; time: number; output: string };
};
type Alignment = { characters: string[]; character_start_times_seconds: number[] };

function isAlignment(value: unknown): value is Alignment {
  return (
    typeof value === 'object' &&
    value !== null &&
    'characters' in value &&
    Array.isArray(value.characters) &&
    value.characters.every((character: unknown) => typeof character === 'string') &&
    'character_start_times_seconds' in value &&
    Array.isArray(value.character_start_times_seconds) &&
    value.character_start_times_seconds.every((time: unknown) => typeof time === 'number')
  );
}

function phraseTime(file: string, phrase: string, occurrence = 1, offset = 0): number {
  const parsed: unknown = JSON.parse(readFileSync(join(REC, file), 'utf8'));
  if (!isAlignment(parsed)) throw new Error(`invalid alignment data in ${file}`);
  const alignment = parsed;
  const text = alignment.characters.join('');
  let index = -1;
  for (let count = 0; count < occurrence; count += 1) {
    index = text.indexOf(phrase, index + 1);
    if (index < 0)
      throw new Error(
        `phrase ${JSON.stringify(phrase)} occurrence ${occurrence} not found in ${file}`,
      );
  }
  const characterStartTime = alignment.character_start_times_seconds[index];
  if (characterStartTime === undefined)
    throw new Error(`timestamp missing for phrase ${JSON.stringify(phrase)} in ${file}`);
  return Math.round((characterStartTime + offset) * 100) / 100;
}

const time = (scene: number, phrase: string, occurrence = 1, offset = 0) =>
  phraseTime(`../vo/scene-${scene}.alignment.json`, phrase, occurrence, offset);
const slowTime = (scene: number, phrase: string, occurrence = 1, offset = 0) =>
  phraseTime(`../vo-slow/scene-${scene}.alignment.json`, phrase, occurrence, offset);

const SPECS: Record<string, Spec> = {
  'scene-02-copies': {
    source: 'scene-02-copies.retimed.mp4',
    recordingStart: 0,
    recordingEnd: 12.1,
    mode: 'hold',
    suffix: '.slow',
    anchors: [
      [1.03, 5.5],
      [1.74, 6.4],
      [2.68, 7.9],
      [5.38, 8.8, { start: 3.2, end: 5.2 }],
      [7.27, 10.7],
      [7.93, 11.4],
      [8.85, 12.3],
      [9.32, 13.3],
      [10.39, 14.5],
    ],
    clicks: [
      { t: 1.03, x: 236, y: 125, label: 'intent.md' },
      { t: 7.27, x: 236, y: 125, label: 'intent-1 copy.md' },
      { t: 9.32, x: 236, y: 151, label: 'intent-2.md' },
      { t: 10.39, x: 1576, y: 295, label: 'строка' },
    ],
  },
  'scene-02-compare': {
    source: 'scene-02-compare.mp4',
    recordingStart: 0,
    recordingEnd: 13.4,
    mode: 'hold',
    suffix: '.slow',
    anchors: [
      [1.16, 21.8],
      [7, 33],
    ],
    clicks: [
      { t: 1.16, x: 370, y: 150, label: 'intent-1.md' },
      { t: 7, x: 962, y: 115, label: 'intent-2.md' },
    ],
  },
  'scene-02-newfolder': {
    source: 'scene-02-newfolder.mp4',
    recordingStart: 0,
    recordingEnd: 8,
    mode: 'hold',
    suffix: '.slow',
    anchors: [
      [1.86, 48.8],
      [3.04, 50.2],
      [4.64, 51.9],
      [6.25, 53.5],
      [8, 55.3],
    ],
    clicks: [
      { t: 1.88, x: 336, y: 95, label: 'New Folder' },
      { t: 4.64, x: 236, y: 151, label: 'intent.md' },
      { t: 6.25, x: 236, y: 125, label: 'с-git' },
    ],
  },
  'scene-03-init': {
    source: 'scene-03-init.mp4',
    recordingStart: 0,
    recordingEnd: 4.4,
    mode: 'hold',
    suffix: '.v3',
    anchors: [
      [1.15, 2],
      [2.77, 3.65],
    ],
  },
  'scene-03-commit': {
    source: 'scene-03-commit.mp4',
    recordingStart: 0,
    recordingEnd: 9,
    mode: 'hold',
    suffix: '.v3',
    anchors: [
      [1.79, 10.9],
      [3.2, 12.95],
      [3.3, 13.9],
      [4.54, 16.6],
    ],
  },
  'scene-04-graph': {
    source: 'scene-04-graph.mp4',
    recordingStart: 1.43,
    recordingEnd: 9,
    mode: 'hold',
    suffix: '.v3',
    anchors: [
      [1.93, 0.5],
      [3.53, 2.1],
      [4.87, 3.45],
      [7.27, 5.85],
    ],
  },
  'scene-04-diff': {
    source: 'scene-04-diff.mp4',
    recordingStart: 3.9,
    recordingEnd: 8.4,
    mode: 'hold',
    suffix: '.v3',
    anchors: [[4.95, 8.35]],
  },
  'scene-05-ignore': {
    source: 'scene-05-ignore.mp4',
    recordingStart: 1,
    recordingEnd: 11.3,
    mode: 'hold',
    suffix: '',
    anchors: [
      [1.8, time(5, 'Черновик', 1, 0.85)],
      [10.2, time(5, 'остаётся', 1, 0.43)],
    ],
  },
  'scene-06-branch': {
    source: 'scene-06-branch.mp4',
    recordingStart: 0,
    recordingEnd: 8.5,
    mode: 'hold',
    suffix: '',
    anchors: [
      [1.13, time(6, 'ветку')],
      [2.76, time(6, 'истории', 1, 0.1)],
      [5.68, time(6, 'Правьте')],
    ],
  },
  'scene-06-switch': {
    source: 'scene-06-switch.mp4',
    recordingStart: 0,
    recordingEnd: 7.63,
    mode: 'hold',
    suffix: '',
    anchors: [
      [1.14, time(6, 'сохраняйте', 1, 0.78)],
      [2.76, time(6, 'сохраняйте', 1, 2.4)],
    ],
  },
  'scene-07-merge': {
    source: 'scene-07-merge.mp4',
    recordingStart: 0,
    recordingEnd: 9.07,
    mode: 'hold',
    suffix: '',
    anchors: [[2.95, time(7, 'попадают')]],
  },
  'scene-08-remote': {
    source: 'scene-08-remote.mp4',
    recordingStart: 0,
    recordingEnd: 11.3,
    mode: 'hold',
    suffix: '.slow',
    anchors: [
      [6.43, 39.43],
      [11.3, 47.5],
    ],
  },
  'scene-09-push': {
    source: 'scene-09-push.mp4',
    recordingStart: 0,
    recordingEnd: 13.4,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: () => {
      const base = slowTime(9, 'Добавьте пункт');
      return [
        [1.14, base + 0.3],
        [3.18, base + 1.7],
        [5.48, base + 3],
        [6.88, base + 4.3],
        [8.84, base + 6.26],
        [11.24, base + 8.7],
      ];
    },
  },
  'scene-09-gitlab-branch': {
    source: 'scene-09-gitlab-branch.mp4',
    recordingStart: 5.3,
    recordingEnd: 9,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: () => {
      const base = slowTime(9, 'Откройте проект');
      return [
        [5.4, base + 1.84],
        [6.24, base + 4.04, 'slow'],
        [8, base + 5.8],
      ];
    },
    clicks: [
      { t: 5.4, x: 436, y: 276, label: 'limit-rows' },
      { t: 6.24, x: 594, y: 571, label: 'intent.md' },
    ],
  },
  'scene-10-pull': {
    source: 'scene-14-pull.mp4',
    outputName: 'scene-14-pull',
    recordingStart: 4.3,
    recordingEnd: 13.4,
    mode: 'hold',
    suffix: '',
    posterFrame: {
      source: 'scene-13-merge.mp4',
      time: 11,
      output: 'scene-10-merged.png',
    },
    anchors: [
      [5.2, time(10, 'компьютер', 1, 0.17)],
      [7.05, time(10, 'компьютер', 1, 1.67), { start: 6.7, end: 7.05 }],
      [8.35, time(10, 'компьютер', 1, 2.57), { start: 7.65, end: 8.05 }],
    ],
  },
  'scene-11-comment': {
    source: 'scene-11-comment.mp4',
    recordingStart: 5.33,
    recordingEnd: 12.8,
    mode: 'slow-or-cut',
    suffix: '.slow',
    tail: 2.3,
    anchors: () => [
      [6.93, slowTime(11, 'Он спрашивает', 1, 0.2)],
      [8.79, slowTime(11, 'Он спрашивает', 1, 2.06)],
      [10.72, slowTime(11, 'Замечание публикуется', 1, 1.44)],
    ],
    clicks: [
      { t: 6.93, x: 126, y: 752, label: 'Comment' },
      { t: 8.79, x: 756, y: 539, label: '' },
      { t: 10.72, x: 499, y: 710, label: 'Add comment now' },
    ],
  },
  'scene-12-fix': {
    source: 'scene-12-fix.mp4',
    recordingStart: 0,
    recordingEnd: 15.7,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: [
      [1.3, 5.6],
      [3.96, 7.6],
      [6.83, 8.9],
      [8.39, 10.46],
      [10.66, 12.73],
      [13.19, 15.26],
    ],
  },
  'scene-12-mr-updated': {
    source: 'scene-12-mr-updated.mp4',
    recordingStart: 0,
    recordingEnd: 12.6,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: [
      [1.02, 23.2],
      [1.7, 23.9],
      [4.08, 25.2],
      [6.2, 25.9],
      [7.75, 26.8],
      [8.8, 27.85],
      [10.05, 29.1],
      [11.8, 30.85],
    ],
  },
  'scene-13-merge': {
    source: 'scene-13-merge.mp4',
    recordingStart: 0.3,
    recordingEnd: 17,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: [
      [2.63, 13.6],
      [4.6, 15.57],
      [6.8, 16.6],
      [9.6, 17.4],
      [11.11, 18.4],
      [12, 19.29],
      [14.47, 19.9],
      [14.9, 20.33],
    ],
    clicks: [
      { t: 2.63, x: 442, y: 540, label: 'Merge' },
      { t: 11.11, x: 160, y: 179, label: '' },
      { t: 14.47, x: 594, y: 436, label: 'intent.md' },
    ],
  },
  'scene-14-pull': {
    source: 'scene-14-pull.mp4',
    recordingStart: 0.15,
    recordingEnd: 15.77,
    mode: 'slow-or-cut',
    suffix: '.slow',
    anchors: [
      [1.15, 4.5],
      [2.8, 5.8],
      [5.2, 7],
      [8.35, 8.55],
      [9.4, 9.6],
      [12.65, 15.5],
    ],
    clicks: [
      { t: 1.15, x: 118, y: 1057, label: 'limit-rows' },
      { t: 2.8, x: 962, y: 274, label: 'main' },
      { t: 5.2, x: 37, y: 205, label: 'Source Control' },
      { t: 8.35, x: 542, y: 576, label: 'Pull' },
    ],
  },
};

export function sceneNames(): string[] {
  return Object.keys(SPECS);
}

export function sceneNamesForArgs(names: string[]): string[] {
  return names.length === 0 ? sceneNames() : names;
}

function anchorsOf(spec: Spec): Anchor[] {
  return typeof spec.anchors === 'function' ? spec.anchors() : spec.anchors;
}

export function getPlan(name: string) {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  const segments = planTimeline(spec.recordingStart, spec.recordingEnd, anchorsOf(spec), spec.mode);
  if (spec.tail) segments.at(-1)!.hold += spec.tail;
  return segments;
}

export function getPosterFrame(name: string): Spec['posterFrame'] {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  return spec.posterFrame;
}

function extractSpecPosterFrame(spec: Spec): void {
  if (!spec.posterFrame) return;
  extractPosterAtTime(
    join(REC, spec.posterFrame.source),
    spec.posterFrame.time,
    join(REC, spec.posterFrame.output),
  );
}

function build(name: string, extractAuxiliaryPoster = true): void {
  const spec = SPECS[name];
  if (!spec) throw new Error(`unknown recording name: ${name}`);
  const anchors = anchorsOf(spec);
  const segments = getPlan(name);
  const expectedDuration = timelineDuration(segments);
  const firstAnchor = anchors[0];
  if (!firstAnchor) throw new Error(`recording ${name} has no anchors`);
  const dataStart = firstAnchor[1] - derivedTime(segments, firstAnchor[0]);
  for (let index = 0; index < anchors.length - 1; index += 1) {
    const current = anchors[index];
    const next = anchors[index + 1];
    if (!current || !next) throw new Error(`recording ${name} has a missing anchor`);
    const recordingSpan = next[0] - current[0];
    const sceneSpan = next[1] - current[1];
    if (sceneSpan < recordingSpan - 0.05) {
      console.warn(
        `CUT ${name}: recording ${current[0]}-${next[0]} shortened to ${sceneSpan.toFixed(2)}s`,
      );
    }
  }

  const outputName = spec.outputName ?? name;
  const output = join(REC, `${outputName}${spec.suffix}.retimed.mp4`);
  renderVideo(join(REC, spec.source), output, segments);
  extractPoster(output, join(REC, `${outputName}${spec.suffix}.retimed.first.png`));
  if (extractAuxiliaryPoster) extractSpecPosterFrame(spec);
  const actualDuration = probeDuration(output);
  if (Math.abs(actualDuration - expectedDuration) > 1 / 30)
    throw new Error(`encoded duration ${actualDuration} differs from plan ${expectedDuration}`);

  let clicks = spec.clicks;
  if (!clicks) {
    try {
      clicks = parseClicks(readFileSync(join(REC, `${name}.clicks.json`), 'utf8'));
    } catch (error) {
      if (!isMissingFileError(error)) throw error;
      clicks = [];
    }
  }
  const mappedClicks = clicks
    .filter((click) => spec.recordingStart - 1e-6 <= click.t && click.t <= spec.recordingEnd + 1e-6)
    .map((click) => {
      const time = derivedTime(segments, click.t);
      return { ...click, t: Number(time.toFixed(2)), scene: Number((time + dataStart).toFixed(2)) };
    });
  console.log(
    `${name}: data-start=${dataStart.toFixed(2)} duration=${actualDuration.toFixed(2)} (plan ${expectedDuration.toFixed(2)})`,
  );
  console.log('  clicks:', JSON.stringify(mappedClicks, undefined, 2));
  console.log(
    '  scene anchors:',
    JSON.stringify(
      anchors.map(([time]) => [time, Number((derivedTime(segments, time) + dataStart).toFixed(2))]),
    ),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    const scene10 = SPECS['scene-10-pull'];
    if (!scene10) throw new Error('scene-10-pull poster config is missing');
    extractSpecPosterFrame(scene10);
    for (const name of sceneNamesForArgs(names)) build(name, false);
  } else {
    for (const name of sceneNamesForArgs(names)) build(name);
  }
}
