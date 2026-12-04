import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import {
  buildCaptionEdition,
  CAPTION_MANIFEST,
  pinCaptionEdition,
  type CaptionPins,
} from './caption-delivery.ts';
import { publishedVideos } from './landing-video.ts';
import { readVideoManifest } from './video-manifest.ts';

const root = resolve(import.meta.dirname, '..');
const only = new Set(process.argv.slice(2));
const pins: CaptionPins = {};
for (const { manifest } of publishedVideos()) {
  if (only.size && !only.has(basename(dirname(manifest)))) continue;
  const media = await readVideoManifest(root, { manifest });
  for (const video of [media, media.localized?.en?.video]) {
    if (video)
      pins[video.sha256] = pinCaptionEdition(await buildCaptionEdition(root, manifest, video));
  }
}
assert.ok(Object.keys(pins).length > 0, 'No caption editions selected');
const file = resolve(root, CAPTION_MANIFEST);
const expected = `${JSON.stringify(pins, null, 2)}\n`;
if (process.env.CAPTION_PINS_CHECK === '1') assert.equal(await readFile(file, 'utf8'), expected);
else await writeFile(file, expected);
