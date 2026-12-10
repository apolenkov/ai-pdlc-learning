import assert from 'node:assert/strict';
import test from 'node:test';
import { planScene } from './retime-scene-01.ts';

await test('preserves typing intervals while holding frames to phrase anchors', () => {
  const result = planScene({ first: 1.5, typed: 8.5, error: 14, swap: 20.5 }, [
    { t: 1.66, x: 1, y: 1 },
    { t: 8, x: 2, y: 2 },
    { t: 12, x: 3, y: 3 },
  ]);
  assert.equal(result.duration, Math.ceil(21.05 * 30) / 30);
  assert.deepEqual(
    result.segments.slice(2, 4).map(({ start, end }) => [start, end]),
    [
      [8, 9.2],
      [9.6, 10.45],
    ],
  );
  assert.ok(result.segments.slice(2, 4).every((segment) => segment.hold < 1e-9));
  assert.equal(result.clicks[0].t, 1.5);
  assert.equal(result.clicks[1].t, 5.7);
  assert.equal(result.clicks[2].t, 14);
});

await test('rejects captures whose click timing no longer matches the planned cuts', () => {
  assert.throws(
    () =>
      planScene({ first: 1.5, typed: 8.5, error: 14, swap: 20.5 }, [
        { t: 1.66, x: 1, y: 1 },
        { t: 4, x: 2, y: 2 },
        { t: 12, x: 3, y: 3 },
      ]),
    /Capture changed/,
  );
});
