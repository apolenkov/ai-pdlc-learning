#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const videoRoot = resolve(root, '..');
const input = resolve(videoRoot, 'landing-route.en.vtt');
const output = resolve(videoRoot, 'landing-route.en.vtt');
const original = readFileSync(input, 'utf8').trim();
const cues = original.split(/\n\s*\n/u).flatMap((block) => {
  const lines = block.split(/\r?\n/u);
  if (lines.length < 3 || !lines[1].includes('-->')) return [];
  return [{ id: lines[0], text: lines.slice(2).join(' ').trim() }];
});
const groups = [[0, 1, 2], [3, 4, 5, 6, 7], [8, 9, 10, 11], [12, 13], [14, 15, 16]];
const chapters = JSON.parse(readFileSync(join(videoRoot, 'landing-route.chapters.json'), 'utf8'));
const sceneDurations = JSON.parse(readFileSync(join(root, 'scenes.json'), 'utf8')).map(
  ({ duration }) => duration,
);
const formatTime = (seconds) => {
  const whole = Math.floor(seconds);
  const millis = Math.round((seconds - whole) * 1000);
  const normalizedWhole = millis === 1000 ? whole + 1 : whole;
  const normalizedMillis = millis === 1000 ? 0 : millis;
  const hours = Math.floor(normalizedWhole / 3600);
  const minutes = Math.floor((normalizedWhole % 3600) / 60);
  const remainder = normalizedWhole % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}.${String(normalizedMillis).padStart(3, '0')}`;
};

assert.equal(cues.length, 17);
const generated = [];
let sceneOffset = 0;
for (let sceneIndex = 0; sceneIndex < groups.length; sceneIndex += 1) {
  const alignment = JSON.parse(
    readFileSync(
      join(root, 'assets/vo-en', `scene-${String(sceneIndex + 1).padStart(2, '0')}.alignment.json`),
      'utf8',
    ),
  );
  const sceneText = alignment.characters.join('');
  let cursor = 0;
  const sceneCues = [];
  for (const cueIndex of groups[sceneIndex]) {
    const cue = cues[cueIndex];
    const phraseStart = sceneText.indexOf(cue.text, cursor);
    assert.ok(phraseStart >= 0, `Cue ${cue.id} is missing from generated narration`);
    const firstCharacter = phraseStart + cue.text.search(/[\p{L}\p{N}]/u);
    let lastCharacter = phraseStart + cue.text.length - 1;
    while (lastCharacter > firstCharacter && !/[\p{L}\p{N}]/u.test(sceneText[lastCharacter]))
      lastCharacter -= 1;
    // The first chapter opens with two seconds of picture before the narrator speaks.
    const speechOffset = chapters[sceneIndex].speechStart;
    const start = alignment.character_start_times_seconds[firstCharacter] + speechOffset;
    let end =
      alignment.character_end_times_seconds[lastCharacter] + speechOffset + 0.2;
    cursor = phraseStart + cue.text.length;
    sceneCues.push({ id: cue.id, text: cue.text, start, end });
  }
  const sceneEnd = sceneOffset + sceneDurations[sceneIndex];
  sceneCues.forEach((cue, index) => {
    if (sceneCues[index + 1]) cue.end = Math.min(cue.end, sceneCues[index + 1].start - 0.02);
    cue.end = Math.min(cue.end, sceneEnd);
    assert.ok(cue.end > cue.start, `Cue ${cue.id} has no duration`);
    generated.push(cue);
  });
  sceneOffset = sceneEnd;
}
assert.equal(sceneOffset, chapters.at(-1).end);
const result =
  'WEBVTT\n\n' +
  generated
    .map(
      ({ id, start, end, text }) =>
        `${id}\n${formatTime(start)} --> ${formatTime(end)}\n${text}`,
    )
    .join('\n\n') +
  '\n';
writeFileSync(output, result);
process.stdout.write(`Wrote ${generated.length} EN cues aligned to TTS character timings.\n`);
