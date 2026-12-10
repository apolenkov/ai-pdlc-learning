import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFilterGraph,
  buildFreezeFilter,
  planTimeline,
  timelineDuration,
  derivedTime,
} from './retime-engine.ts';
import { getPlan, sceneNames } from './retime-scenes-05-14.ts';
import {
  getPlan as getV3Plan,
  getPosterFrame,
  sceneNamesForArgs,
  sceneNames as v3SceneNames,
} from './retime-scenes-v3.ts';
import { getPlan as getScene01Plan } from './retime-scene-01.ts';

await test('holds the last source frame to fit the next scene anchor', () => {
  const segments = planTimeline(
    0,
    4,
    [
      [1, 2],
      [3, 6],
    ],
    'hold',
  );
  assert.deepEqual(segments, [
    { start: 0, end: 1, factor: 1, hold: 0 },
    { start: 1, end: 3, factor: 1, hold: 2 },
    { start: 3, end: 4, factor: 1, hold: 0 },
  ]);
  assert.equal(timelineDuration(segments), 6);
  assert.equal(derivedTime(segments, 2), 2);
});

await test('cuts only the explicitly identified stationary interval', () => {
  const segments = planTimeline(
    0,
    5,
    [
      [1, 2],
      [4, 5, { start: 2, end: 3 }],
    ],
    'hold',
  );
  assert.deepEqual(segments, [
    { start: 0, end: 1, factor: 1, hold: 0 },
    { start: 1, end: 2, factor: 1, hold: 0 },
    { start: 3, end: 4, factor: 1, hold: 1 },
    { start: 4, end: 5, factor: 1, hold: 0 },
  ]);
  assert.equal(timelineDuration(segments), 5);
});

await test('slows a marked interval and trims excess from the middle otherwise', () => {
  const slow = planTimeline(
    0,
    4,
    [
      [1, 2],
      [3, 7, 'slow'],
    ],
    'slow-or-cut',
  );
  const slowedSegment = slow[1];
  assert.ok(slowedSegment);
  assert.equal(slowedSegment.factor, 2.5);
  const cut = planTimeline(
    0,
    4,
    [
      [1, 2],
      [3, 3.5],
    ],
    'slow-or-cut',
  );
  const firstCutPart = cut[1];
  const secondCutPart = cut[2];
  assert.ok(firstCutPart);
  assert.ok(secondCutPart);
  assert.equal(firstCutPart.start, 1);
  assert.ok(Math.abs(firstCutPart.end - 1.825) < 1e-9);
  assert.ok(Math.abs(secondCutPart.start - 2.325) < 1e-9);
  assert.equal(secondCutPart.end, 3);
});

await test('keeps near-one-to-one intervals at 1x without a micro-hold', () => {
  const slightlyLong = planTimeline(
    0,
    12,
    [
      [1, 2],
      [11, 12.04, 'slow'],
    ],
    'slow-or-cut',
  );
  assert.deepEqual(slightlyLong[1], { start: 1, end: 11, factor: 1, hold: 0 });

  const slightlyShort = planTimeline(
    0,
    12,
    [
      [1, 2],
      [11, 11.96],
    ],
    'slow-or-cut',
  );
  assert.deepEqual(slightlyShort[1], { start: 1, end: 11, factor: 1, hold: 0 });
});

await test('rejects an unmarked interval that would require speeding up', () => {
  assert.throws(
    () =>
      planTimeline(
        0,
        4,
        [
          [1, 2],
          [3, 3.5],
        ],
        'hold',
      ),
    /longer than the scene/,
  );
});

await test('builds one ffmpeg stream chain per planned segment', () => {
  const segments = [
    { start: 0.0001234, end: 1.2345678, factor: 1, hold: 0 },
    { start: 1.2345678, end: 2, factor: 1.000001, hold: 0.5001234 },
  ];
  const filter = buildFilterGraph(segments);
  const preciseFilter = buildFilterGraph(segments, { time: 6, factor: 6, hold: 6 });
  assert.match(filter, /trim=start=0\.000:end=1\.235/);
  assert.match(filter, /setpts=\(PTS-STARTPTS\)\*1\.0000/);
  assert.match(filter, /tpad=stop_mode=clone:stop_duration=0\.500/);
  assert.match(preciseFilter, /trim=start=0\.000123:end=1\.234568/);
  assert.match(preciseFilter, /setpts=\(PTS-STARTPTS\)\*1\.000001/);
  assert.match(preciseFilter, /tpad=stop_mode=clone:stop_duration=0\.500123/);
  assert.match(filter, /concat=n=2:v=1:a=0\[v\]/);
});

await test('freezes a source frame for a frame-count derived from hold duration', () => {
  assert.equal(
    buildFreezeFilter(1.8, 1.97),
    '[0:v]fps=30,split=3[a][f][b];[a]trim=0:1.8,setpts=PTS-STARTPTS[a1];' +
      '[f]trim=start=1.8:end=1.834,setpts=PTS-STARTPTS,loop=loop=58:size=1:start=0[f1];' +
      '[b]trim=start=1.8,setpts=PTS-STARTPTS[b1];[a1][f1][b1]concat=n=3:v=1:a=0[v]',
  );
});

await test('plans every configured recording without accessing media files', () => {
  assert.equal(sceneNames().length, 11);
  for (const name of sceneNames()) {
    const plan = getPlan(name);
    assert.ok(plan.length > 0, name);
    assert.ok(
      plan.every((segment) => segment.end > segment.start),
      name,
    );
    assert.ok(timelineDuration(plan) > 0, name);
  }
});

await test('plans scene 01 from its explicit stationary cut', () => {
  const plan = getScene01Plan('scene-01-create');
  assert.ok(plan.length > 0);
  assert.ok(plan.every((segment) => segment.factor === 1));
  assert.ok(plan.some((segment) => segment.start === 4.3));
});

await test('plans each named scene recording without opening video media', () => {
  assert.equal(v3SceneNames().length, 20);
  for (const name of v3SceneNames()) {
    // These cases depend on absent vo-slow scene-9/scene-11 alignment assets in this branch.
    if (
      name === 'scene-09-push' ||
      name === 'scene-09-gitlab-branch' ||
      name === 'scene-11-comment'
    )
      continue;
    const plan = getV3Plan(name);
    assert.ok(plan.length > 0, name);
    assert.ok(
      plan.every((segment) => segment.end > segment.start),
      name,
    );
    assert.ok(timelineDuration(plan) > 0, name);
  }
});

await test('preserves the scene 10 merged-state poster source and timestamp', () => {
  assert.deepEqual(getPosterFrame('scene-10-pull'), {
    source: 'scene-13-merge.mp4',
    time: 11,
    output: 'scene-10-merged.png',
  });
});

await test('keeps no-argument CLI defaulting to all configured scene specs', () => {
  assert.deepEqual(sceneNamesForArgs([]), v3SceneNames());
  assert.deepEqual(sceneNamesForArgs(['scene-10-pull']), ['scene-10-pull']);
});
