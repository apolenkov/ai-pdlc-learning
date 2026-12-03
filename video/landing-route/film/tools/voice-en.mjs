#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const voiceId = 'zWSsRd3J6WyZFl12aGMB';
const modelId = 'eleven_v4';
const sceneSpeeds = [0.85, 1.15, 1.15, 1.15, 1.15];
const sceneGroups = [[1, 2, 3], [4, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14], [15, 16, 17]];
const sceneDurations = JSON.parse(readFileSync(join(root, 'scenes.json'), 'utf8')).map(
  ({ duration }) => duration,
);
const vtt = readFileSync(resolve(root, '../landing-route.en.vtt'), 'utf8');
const blocks = vtt.trim().split(/\n\s*\n/u);
const captions = blocks.flatMap((block) => {
  const lines = block.split(/\r?\n/u);
  return lines.length >= 3 && lines[1].includes('-->')
    ? [{ cue: Number(lines[0]), text: lines.slice(2).join(' ').trim() }]
    : [];
});
assert.deepEqual(captions.map(({ cue }) => cue), Array.from({ length: 17 }, (_, i) => i + 1));
const texts = sceneGroups.map((group) =>
  group.map((cue) => captions[cue - 1].text).join(' '),
);
const selectedScenes = process.argv[2] ? [Number(process.argv[2]) - 1] : texts.map((_, index) => index);
assert.ok(selectedScenes.every((index) => Number.isInteger(index) && index >= 0 && index < 5));
const storyboardPath = join(root, 'work/vo-input.en.md');
writeFileSync(
  storyboardPath,
  [
    '# English narration for the landing film',
    '',
    'Allan, eleven_v4, language en. Scene 1 uses speed 0.85 to match the original lead; scenes 2–5 use speed 1.15 to fit their scene lengths. Source VTT has 17 cues, grouped by scene.',
    '',
    ...texts.map((text, index) => `**${index + 1}. Scene ${index + 1}** ${text}`),
    '',
  ].join('\n'),
);

const key = (command) => {
  const result = spawnSync('elevenlabs-key', [command], { encoding: 'utf8' });
  if (result.status !== 0 || !result.stdout?.trim())
    throw new Error(`elevenlabs-key ${command} failed`);
  return result.stdout.trim();
};

const call = (text, directory, speed) => {
  const requestPath = join(directory, 'request.json');
  const responsePath = join(directory, 'response.json');
  const headersPath = join(directory, 'headers.txt');
  const body = {
    text,
    model_id: modelId,
    language_code: 'en',
    voice_settings: { speed },
  };
  writeFileSync(requestPath, JSON.stringify(body));

  const config = [
    `proxy = "${key('proxy')}"`,
    `header = "xi-api-key: ${key('get')}"`,
    'header = "Content-Type: application/json"',
    '',
  ].join('\n');
  const result = spawnSync(
    'curl',
    [
      '-sS',
      '-K',
      '-',
      '-m',
      '300',
      '-D',
      headersPath,
      '-o',
      responsePath,
      '--data-binary',
      `@${requestPath}`,
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`,
    ],
    { input: config, encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error('ElevenLabs request failed');

  const headers = readFileSync(headersPath, 'utf8');
  const status = [...headers.matchAll(/^HTTP\/[\d.]+ (\d+)/gmu)].at(-1)?.[1];
  if (status !== '200') throw new Error(`ElevenLabs HTTP status ${status ?? 'unavailable'}`);
  const json = JSON.parse(readFileSync(responsePath, 'utf8'));
  assert.ok(json.audio_base64 && json.alignment);
  assert.deepEqual(
    json.alignment.characters.join(''),
    text,
    'TTS character alignment differs from the scene narration',
  );
  const requestId = /^request-id: (\S+)/imu.exec(headers)?.[1];
  const characterCount = /^x-character-count: (\d+)/imu.exec(headers)?.[1];
  return {
    audio: Buffer.from(json.audio_base64, 'base64'),
    alignment: json.alignment,
    requestId,
    characterCount: Number(characterCount ?? text.length),
  };
};

const output = join(root, 'assets/vo-en');
mkdirSync(output, { recursive: true });
const tmp = mkdtempSync(join(output, '.voice-en-'));
try {
  let totalCharacters = 0;
  for (const index of selectedScenes) {
    const result = call(texts[index], tmp, sceneSpeeds[index]);
    const speechEnd = result.alignment.character_end_times_seconds.at(-1);
    const limit = sceneDurations[index] - 0.15;
    assert.ok(
      speechEnd <= limit,
      `Scene ${index + 1} speech reaches ${speechEnd.toFixed(2)}s, beyond ${limit.toFixed(2)}s`,
    );
    const stem = `scene-${String(index + 1).padStart(2, '0')}`;
    writeFileSync(join(output, `${stem}.mp3`), result.audio);
    writeFileSync(join(output, `${stem}.alignment.json`), JSON.stringify(result.alignment));
    totalCharacters += result.characterCount;
    process.stdout.write(
      `scene ${index + 1}: ${texts[index].length} input characters, speech ${speechEnd.toFixed(2)}s of ${sceneDurations[index].toFixed(2)}s\n`,
    );
  }
  process.stdout.write(`input characters processed in this run: ${totalCharacters}\n`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
