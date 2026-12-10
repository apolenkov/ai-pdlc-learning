import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { alignLocalNarration } from '../video/_shared/pilot-en/align-local-narration.ts';
import { insertPartHolds, retimeSubtitles } from '../video/block-map/pilot-en/retime.ts';
import {
  retimeBlockR1Audio,
  retimeBlockR1Captions,
  type BlockR1RetimingSettings,
} from '../video/block-r1/pilot-en/retime.ts';
import { makeWave, readWave } from '../video/_shared/pilot-en/wave.ts';

function fixtureDirectory(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function samples(count: number): Buffer {
  const bytes = Buffer.alloc(count * 2);
  for (let index = 0; index < count; index += 1) bytes.writeInt16LE(index % 251, index * 2);
  return bytes;
}

await test('aligns synthetic WAVE narration to matching VTT words and preserves sample bytes', () => {
  const root = fixtureDirectory('pilot-align-');
  try {
    const media = join(root, 'media');
    const output = join(root, 'film');
    const synthesis = join(output, 'en-synthesis');
    mkdirSync(media);
    mkdirSync(synthesis, { recursive: true });

    const captions =
      'WEBVTT\n\n' +
      '00:00:00.100 --> 00:00:00.400\nHello, world!\n\n' +
      'screen-01\n00:00:00.500 --> 00:00:00.700\nVisible title\n';
    writeFileSync(join(media, 'film.vtt'), captions);
    writeFileSync(join(media, 'film.ru-audio.en.vtt'), captions);
    writeFileSync(join(media, 'film.ru-audio.he.vtt'), captions);
    writeFileSync(
      join(output, 'en-narration-plan.json'),
      JSON.stringify({ '01': { start: 0, end: 1 } }),
    );
    const streamedWave = makeWave(samples(48_000));
    streamedWave.writeUInt32LE(0xffff_ffff, 40);
    writeFileSync(join(synthesis, 'scene-01.wav'), streamedWave);
    writeFileSync(
      join(synthesis, 'asr-01.json'),
      JSON.stringify({
        transcription: [
          {
            tokens: [
              { text: 'Hello,', offsets: { from: 100, to: 250 } },
              { text: 'world!', offsets: { from: 250, to: 400 } },
            ],
          },
        ],
      }),
    );

    alignLocalNarration(media, output);

    const aligned = readWave(readFileSync(join(synthesis, 'narration.wav')));
    assert.equal(aligned.sampleRate, 48_000);
    assert.equal(aligned.samples.length, 52_800 * 2);
    assert.deepEqual(aligned.samples.subarray(0, 6_400), Buffer.alloc(6_400));
    assert.deepEqual(aligned.samples.subarray(6_400, 102_400), samples(48_000));
    assert.deepEqual(aligned.samples.subarray(102_400), Buffer.alloc(3_200));
    assert.match(
      readFileSync(join(synthesis, 'film.en-audio.en.vtt'), 'utf8'),
      /00:00:00\.167 --> 00:00:00\.467\nHello, world!\n/,
    );
    assert.match(
      readFileSync(join(synthesis, 'film.en-audio.en.vtt'), 'utf8'),
      /screen-01\n00:00:00\.500 --> 00:00:00\.700\nVisible title/,
    );
    assert.match(
      readFileSync(join(synthesis, 'alignment.tsv'), 'utf8'),
      /01\t1\.0000\t10\t10\t167\t467/,
    );
    writeFileSync(
      join(synthesis, 'asr-01.json'),
      JSON.stringify({
        transcription: [
          {
            tokens: [
              { text: 'Hella,', offsets: { from: 100, to: 250 } },
              { text: 'world!', offsets: { from: 250, to: 400 } },
            ],
          },
        ],
      }),
    );
    alignLocalNarration(media, output);
    assert.match(
      readFileSync(join(synthesis, 'alignment.tsv'), 'utf8'),
      /01\t0\.9000\t10\t10\t167\t467/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('interpolates the final aligned VTT endpoint without producing NaN', () => {
  const root = fixtureDirectory('pilot-align-endpoint-');
  try {
    const media = join(root, 'media');
    const output = join(root, 'film');
    const synthesis = join(output, 'en-synthesis');
    mkdirSync(media);
    mkdirSync(synthesis, { recursive: true });

    const captions =
      'WEBVTT\n\n' +
      '00:00:00.100 --> 00:00:00.550\nHello,\n\n' +
      '00:00:00.550 --> 00:00:01.000\nworld!\n';
    writeFileSync(
      join(media, 'film.vtt'),
      'WEBVTT\n\n00:00:00.900 --> 00:00:01.000\nHello, world!\n',
    );
    writeFileSync(join(media, 'film.ru-audio.en.vtt'), captions);
    writeFileSync(join(media, 'film.ru-audio.he.vtt'), captions);
    writeFileSync(
      join(output, 'en-narration-plan.json'),
      JSON.stringify({ '01': { start: 0, end: 1 } }),
    );
    writeFileSync(join(synthesis, 'scene-01.wav'), makeWave(samples(48_000)));
    writeFileSync(
      join(synthesis, 'asr-01.json'),
      JSON.stringify({
        transcription: [
          {
            tokens: [
              { text: 'Hello,', offsets: { from: 100, to: 550 } },
              { text: 'world!', offsets: { from: 550, to: 1_000 } },
            ],
          },
        ],
      }),
    );

    alignLocalNarration(media, output);

    const alignedEnglish = readFileSync(join(synthesis, 'film.en-audio.en.vtt'), 'utf8');
    const alignedRussian = readFileSync(join(synthesis, 'film.en-audio.ru.vtt'), 'utf8');
    assert.match(alignedEnglish, /00:00:00\.617 --> 00:00:01\.067\nworld!/);
    assert.match(alignedRussian, /00:00:00\.967 --> 00:00:01\.067\nHello, world!/);
    assert.doesNotMatch(`${alignedEnglish}\n${alignedRussian}`, /NaN/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('inserts PCM holds and shifts synthetic VTT cues at cut boundaries like the pilot', () => {
  const input = makeWave(samples(144));
  const held = insertPartHolds(input, 3, [1, 2], 1);
  const result = readWave(held);
  const original = samples(144);
  const heldSamples = Buffer.concat([
    original.subarray(0, 96),
    Buffer.alloc(96),
    original.subarray(96, 192),
    Buffer.alloc(96),
    original.subarray(192),
  ]);
  assert.deepEqual(result.samples, heldSamples);
  assert.equal(result.sampleRate, 48_000);

  const captions =
    'WEBVTT\n\n' +
    '00:00:00.000 --> 00:00:00.001\nBefore cut\n\n' +
    '00:00:00.001 --> 00:00:00.002\nAfter cut\n';
  const retimed = retimeSubtitles(
    captions,
    [
      [0, 1],
      [1, 2],
    ],
    [1],
    1,
    false,
  );
  assert.match(retimed, /00:00:00\.000 --> 00:00:00\.001\nBefore cut/);
  assert.match(retimed, /00:00:00\.002 --> 00:00:00\.003\nAfter cut/);

  const fifteenthCue = Array.from(
    { length: 15 },
    (_, index) => `00:00:00.000 --> 00:00:00.001\nCue ${index + 1}`,
  ).join('\n\n');
  const sourceTimes: Array<[number, number]> = Array.from({ length: 14 }, () => [0, 1]);
  sourceTimes.push([49_000, 53_706]);
  const retaken = retimeSubtitles(
    fifteenthCue,
    sourceTimes,
    [49_000],
    1_500,
    true,
    [49_143, 53_539],
  );
  assert.match(retaken, /00:00:50\.643 --> 00:00:55\.039\nCue 15/);

  const r1Settings: BlockR1RetimingSettings = {
    durationMs: 100,
    russianGap: { startMs: 20, endMs: 60, shiftMs: 20 },
    englishGap: { startMs: 10, endMs: 70 },
    englishCueIndexes: [0, 2],
    cuePaddingBeforeMs: 0,
    cuePaddingAfterMs: 0,
    cueSpacingMs: 5,
    englishCursorMs: 15,
    maxEnglishRetakeEndMs: 95,
  };
  const r1Samples = samples(4_800);
  const r1Vtt =
    'WEBVTT\n\n' +
    '00:00:00.020 --> 00:00:00.030\nFirst take\n\n' +
    '00:00:00.040 --> 00:00:00.050\nSecond take\n';
  const r1 = retimeBlockR1Audio(makeWave(r1Samples), makeWave(r1Samples), r1Vtt, r1Settings);
  const russianRetime = readWave(r1.russian).samples;
  const englishRetime = readWave(r1.english).samples;
  assert.deepEqual(russianRetime.subarray(0, 1_920), r1Samples.subarray(0, 1_920));
  assert.deepEqual(russianRetime.subarray(1_920, 3_840), Buffer.alloc(1_920));
  assert.deepEqual(russianRetime.subarray(3_840, 5_760), r1Samples.subarray(1_920, 3_840));
  assert.deepEqual(russianRetime.subarray(5_760), r1Samples.subarray(5_760));
  assert.deepEqual(englishRetime.subarray(0, 960), r1Samples.subarray(0, 960));
  assert.deepEqual(englishRetime.subarray(960, 1_440), Buffer.alloc(480));
  assert.deepEqual(englishRetime.subarray(1_440, 2_400), r1Samples.subarray(1_920, 2_880));
  assert.deepEqual(englishRetime.subarray(2_400, 2_880), Buffer.alloc(480));
  assert.deepEqual(englishRetime.subarray(2_880, 3_840), r1Samples.subarray(3_840, 4_800));
  assert.deepEqual(englishRetime.subarray(3_840, 6_720), Buffer.alloc(2_880));
  assert.deepEqual(englishRetime.subarray(6_720), r1Samples.subarray(6_720));
  const r1Captions = retimeBlockR1Captions(r1Vtt, 'en', 'en', r1.shifts, r1Settings);
  assert.match(r1Captions, /00:00:00\.015 --> 00:00:00\.025\nFirst take/);
  assert.match(r1Captions, /00:00:00\.030 --> 00:00:00\.040\nSecond take/);
});
