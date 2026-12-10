import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captionTiming,
  normalizeFfmpegOutput,
  remapChapters,
  timestamp,
  type Chapter,
  type Scene,
} from './mux-batch.ts';

await test('ffmpeg inherit mode does not treat null as captured output', () => {
  assert.equal(normalizeFfmpegOutput(null, false), undefined);
  assert.throws(() => normalizeFfmpegOutput(null, true), /did not return captured output/u);
});

await test('mux timing uses millisecond timestamps and maps a cue into its scene range', () => {
  assert.equal(timestamp(12_345), '00:00:12.345');
  const scenes: Scene[] = [
    { titleStart: 30, start: 45, frames: 92, ru: [0, 90], en: [0, 92] },
    { titleStart: 125, start: 137, frames: 92, ru: [90, 180], en: [92, 184] },
  ];
  assert.equal(
    captionTiming('00:00:01.000 --> 00:00:02.000\nword', scenes, 'ru', 30),
    '00:00:02.500 --> 00:00:03.500\nword',
  );
});

await test('mux rejects a cue that crosses the scene boundary', () => {
  const scenes: Scene[] = [{ titleStart: 30, start: 45, frames: 92, ru: [0, 90], en: [0, 92] }];
  assert.throws(
    () => captionTiming('00:00:02.900 --> 00:00:03.100\nword', scenes, 'ru', 30),
    /crosses a scene boundary/u,
  );
});

await test('chapter timing follows title starts and preserves the speech offset', () => {
  const scenes: Scene[] = [
    { titleStart: 30, start: 45, frames: 92, ru: [0, 90], en: [0, 92] },
    { titleStart: 125, start: 137, frames: 92, ru: [90, 180], en: [92, 184] },
  ];
  const chapters: Chapter[] = [{ start: 0, titleStart: 0, speechStart: 1, end: 3 }];
  remapChapters(chapters, scenes, 30);
  assert.deepEqual(chapters, [{ start: 1, titleStart: 1, speechStart: 2.5, end: 125 / 30 }]);
});
