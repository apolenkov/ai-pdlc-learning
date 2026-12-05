import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

import { CAPTION_LANGUAGES } from '../caption-delivery.ts';
import { COURSE_FILM_VOICES, readCourseFilms } from '../course-film-catalog.ts';
import { verifyVideoAsset, type LocalizedCaptionAsset } from '../video-manifest.ts';
import { cuesOf } from './cue-durations.ts';

export async function readCourseFilmTrackPins(): Promise<Map<string, LocalizedCaptionAsset>> {
  const root = process.cwd();
  const pins = new Map<string, LocalizedCaptionAsset>();
  for (const film of await readCourseFilms(root)) {
    for (const voice of COURSE_FILM_VOICES) {
      for (const language of CAPTION_LANGUAGES) {
        const pin = film.editions[voice].captions[language];
        pins.set(relative(root, resolve(film.source, pin.file)).replaceAll('\\', '/'), pin);
      }
    }
  }
  return pins;
}

export async function checkCourseFilmTracks(
  pins: ReadonlyMap<string, LocalizedCaptionAsset>,
  tracked: ReadonlySet<string>,
  minimum: number,
): Promise<void> {
  for (const [path, pin] of pins) {
    assert.ok(tracked.has(path), `${path}: catalog track must be in Git`);
    const bytes = await readFile(path);
    verifyVideoAsset(bytes, pin);
    const contents = bytes.toString('utf8');
    assert.match(contents, /^WEBVTT\r?\n/u, path);
    const cues = cuesOf(contents);
    assert.ok(cues.length, `${path}: no timed captions`);
    assert.deepEqual(
      cues.filter(({ duration }) => duration + 1e-6 < minimum),
      [],
      `${path}: caption duration below ${minimum} s`,
    );
  }
}
