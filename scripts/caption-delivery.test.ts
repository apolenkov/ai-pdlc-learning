import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';

import {
  CAPTION_LANGUAGES,
  buildCaptionEdition,
  parseEditionSpeech,
  parseSpeech,
  pinCaptionEdition,
  readCaptionPins,
} from './caption-delivery.ts';
import { publishedVideos } from './landing-video.ts';
import { readVideoManifest } from './video-manifest.ts';

await test('all published MP4s regenerate their three pinned subtitle variants', async () => {
  const root = resolve(import.meta.dirname, '..');
  const pins = await readCaptionPins(root);
  assert.ok(pins);
  const fingerprints = new Set<string>();
  for (const { manifest } of publishedVideos()) {
    const film = await readVideoManifest(root, { manifest });
    for (const mp4 of [film, film.localized?.en?.video]) {
      if (!mp4) continue;
      fingerprints.add(mp4.sha256);
      const edition = await buildCaptionEdition(root, manifest, mp4);
      assert.deepEqual(pinCaptionEdition(edition), pins[mp4.sha256], manifest);
      for (const language of CAPTION_LANGUAGES) {
        const track = edition[language].bytes.toString();
        if (language === 'ru') assert.doesNotMatch(track, /^screen-/mu);
        else assert.match(track, /^WEBVTT\n/u);
      }
    }
  }
  assert.equal(fingerprints.size, 35);
  assert.deepEqual(Object.keys(pins).sort(), [...fingerprints].sort());
});

await test('a Hebrew edit preserves the pinned speech intervals for both audio sources', async () => {
  const root = resolve(import.meta.dirname, '..');
  const manifest = 'video/block-r3/video-manifest.json';
  const film = await readVideoManifest(root, { manifest });
  const dub = film.localized?.en;
  assert.ok(dub?.video && dub.captions);
  const original = parseSpeech(
    await readFile(resolve(root, 'video/block-r3/block-r3.he.vtt'), 'utf8'),
    manifest,
  );
  const index = original.findIndex((cue) => cue.start === 155368);
  assert.ok(index >= 0);
  assert.match(original[index]!.text, /אחת עשרה/u);
  for (const [asset, reference] of [
    [film, original],
    [
      dub.video,
      parseSpeech(
        await readFile(resolve(root, 'video/block-r3', dub.captions.file), 'utf8'),
        dub.captions.file,
      ),
    ],
  ] as const) {
    const edition = await buildCaptionEdition(root, manifest, asset);
    const actual = parseEditionSpeech(edition.he.bytes.toString(), edition.he.file);
    assert.match(actual[index]!.text, /עשירית/u);
    assert.deepEqual(
      actual.map(({ start, end }) => [start, end]),
      reference.map(({ start, end }) => [start, end]),
    );
  }
});

await test('a stale source or unknown cue rejects a speech edit', async (t) => {
  const root = resolve(import.meta.dirname, '..');
  const temporary = await mkdtemp(resolve(tmpdir(), 'caption-edit-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const path = 'video/block-r3';
  const folder = resolve(temporary, path);
  const manifest = `${path}/video-manifest.json`;
  await mkdir(resolve(folder, 'captions'), { recursive: true });
  for (const file of [
    'video-manifest.json',
    'block-r3.vtt',
    'block-r3.he.vtt',
    'block-r3.en.vtt',
  ]) {
    await cp(resolve(root, path, file), resolve(folder, file));
  }
  const film = await readVideoManifest(temporary, { manifest });
  for (const [id, message] of [
    ['speech-155368', /source changed/u],
    ['speech-1', /unknown speech edit/u],
  ] as const) {
    await writeFile(
      resolve(folder, 'captions/step1.json'),
      JSON.stringify({
        screen: [],
        speech: { [id]: { he: { before: 'stale', text: 'עשירית' } } },
      }),
    );
    await assert.rejects(buildCaptionEdition(temporary, manifest, film), message);
  }
});
