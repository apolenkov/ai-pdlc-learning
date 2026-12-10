import assert from 'node:assert/strict';
import test from 'node:test';
import { captionTiming, remapChapters, timestamp, type Chapter, type Scene } from './mux-batch.ts';

await test('mux timing uses millisecond timestamps and maps a cue into its scene range', () => {
  assert.equal(timestamp(12_345), '00:00:12.345');
  const scenes: Scene[] = [
    { start: 45, frames: 92, ru: [0, 90], en: [0, 92] },
    { start: 137, frames: 92, ru: [90, 180], en: [92, 184] },
  ];
  assert.equal(
    captionTiming('00:00:01.000 --> 00:00:02.000\nword', scenes, 'ru', 30),
    '00:00:02.500 --> 00:00:03.500\nword',
  );
});

await test('mux rejects a cue that crosses the scene boundary', () => {
  const scenes: Scene[] = [{ start: 45, frames: 92, ru: [0, 90], en: [0, 92] }];
  assert.throws(
    () => captionTiming('00:00:02.900 --> 00:00:03.100\nword', scenes, 'ru', 30),
    /crosses a scene boundary/u,
  );
});

await test('chapter timing follows the edited scene and preserves the speech offset', () => {
  const scenes: Scene[] = [
    { start: 45, frames: 92, ru: [0, 90], en: [0, 92] },
    { start: 137, frames: 92, ru: [90, 180], en: [92, 184] },
  ];
  const chapters: Chapter[] = [{ start: 0, titleStart: 0, speechStart: 1, end: 3 }];
  remapChapters(chapters, scenes, 30);
  assert.deepEqual(chapters, [{ start: 1.5, titleStart: 1.5, speechStart: 2.5, end: 137 / 30 }]);
});
