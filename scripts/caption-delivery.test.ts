import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';

import {
  CAPTION_LANGUAGES,
  buildCaptionEdition,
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
        else assert.match(track, /^screen-/mu);
      }
    }
  }
  assert.equal(fingerprints.size, 35);
  assert.deepEqual(Object.keys(pins).sort(), [...fingerprints].sort());
});
