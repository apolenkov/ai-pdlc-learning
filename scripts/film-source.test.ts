import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  filmSource,
  setFilmSource,
  type FileRequest,
  type FilmElement,
  type HlsLibrary,
} from './film-source.ts';

const PLAYLIST = 'https://course.test/media/film.ru.m3u8';
const OTHER = 'https://course.test/media/film.en.m3u8';

function fakeVideo(native = '') {
  const events: string[] = [];
  const state: FilmElement & { events: string[] } = {
    src: '',
    events,
    canPlayType: () => native,
    querySelector: () => null,
    removeAttribute: () => {
      state.src = '';
    },
    load: () => {},
    dispatchEvent: (event: Event) => events.push(event.type) > 0,
  };
  return { state, video: state };
}

function fakeLibrary(supported = true) {
  const log: string[] = [];
  let fail: ((event: string, data: { fatal: boolean }) => void) | undefined;
  class Hls {
    static Events = { ERROR: 'hlsError' };
    static isSupported = () => supported;
    loadSource(url: string) {
      log.push(`load ${url}`);
    }
    attachMedia() {
      log.push('attach');
    }
    on(_event: string, listener: typeof fail) {
      fail = listener;
    }
    destroy() {
      log.push('destroy');
    }
  }
  return {
    log,
    load: (): Promise<HlsLibrary> => Promise.resolve(Hls),
    error: (fatal: boolean) => fail?.('hlsError', { fatal }),
  };
}

const never = () => Promise.reject(new Error('the library must not load'));

/** The files of one film as a static host answers for them; `missing` names a file it does not have. */
function fakeHost(missing = '') {
  const asked: string[] = [];
  const files = new Map([
    [
      'film.ru.m3u8',
      '#EXT-X-MEDIA:TYPE=AUDIO,URI="voice.m3u8"\n#EXT-X-STREAM-INF:X\npicture.m3u8\n',
    ],
    ['picture.m3u8', '#EXT-X-MAP:URI="picture.mp4"\n#EXTINF:6,\npicture.mp4\n'],
    ['voice.m3u8', '#EXT-X-MAP:URI="voice.mp4"\n#EXTINF:6,\nvoice.mp4\n'],
  ]);
  const request: FileRequest = (url, init) => {
    const name = url.slice(url.lastIndexOf('/') + 1);
    asked.push(`${init?.method ?? 'GET'} ${name}`);
    return Promise.resolve({
      ok: name !== missing,
      text: () => Promise.resolve(files.get(name) ?? ''),
    });
  };
  return { asked, request };
}

await test('an MP4 and a playlist in Safari go straight to the video element', async () => {
  const mp4 = fakeVideo();
  await setFilmSource(mp4.video, 'https://course.test/film.mp4', never);
  assert.equal(mp4.state.src, 'https://course.test/film.mp4');
  const native = fakeVideo('maybe');
  const host = fakeHost();
  await setFilmSource(native.video, PLAYLIST, never, () => true, host.request);
  assert.equal(native.state.src, PLAYLIST);
  assert.equal(filmSource(native.video), PLAYLIST);
  assert.deepEqual(host.asked.filter((line) => line.startsWith('HEAD')).sort(), [
    'HEAD picture.mp4',
    'HEAD voice.mp4',
  ]);
});

await test('Safari reports a video error when any file of the film is missing', async () => {
  for (const missing of ['film.ru.m3u8', 'voice.m3u8', 'voice.mp4', 'picture.mp4']) {
    const { state, video } = fakeVideo('maybe');
    await setFilmSource(video, PLAYLIST, never, () => true, fakeHost(missing).request);
    assert.deepEqual([state.src, ...state.events], ['', 'error'], missing);
  }
});

await test('another browser plays the playlist through hls.js and switching replaces the player', async () => {
  // Chrome says it can play the playlist and still gets hls.js.
  const { state, video } = fakeVideo('maybe');
  const library = fakeLibrary();
  await setFilmSource(video, PLAYLIST, library.load);
  await setFilmSource(video, OTHER, library.load);
  assert.deepEqual(library.log, [
    `load ${PLAYLIST}`,
    'attach',
    'destroy',
    `load ${OTHER}`,
    'attach',
  ]);
  assert.equal(filmSource(video), OTHER);
  library.error(false);
  assert.deepEqual(state.events, []);
  library.error(true);
  assert.deepEqual(state.events, ['error']);
});

await test('only the last requested source is attached', async () => {
  const { video } = fakeVideo();
  const library = fakeLibrary();
  await Promise.all([
    setFilmSource(video, PLAYLIST, library.load),
    setFilmSource(video, OTHER, library.load),
  ]);
  assert.deepEqual(library.log, [`load ${OTHER}`, 'attach']);
});

await test('a browser without media source and a missing library report a video error', async () => {
  const unsupported = fakeVideo();
  await setFilmSource(unsupported.video, PLAYLIST, fakeLibrary(false).load);
  assert.deepEqual(unsupported.state.events, ['error']);
  const nativeOnly = fakeVideo('maybe');
  await setFilmSource(nativeOnly.video, PLAYLIST, fakeLibrary(false).load, () => false);
  assert.equal(nativeOnly.state.src, PLAYLIST);
  const missing = fakeVideo();
  await setFilmSource(missing.video, PLAYLIST, never);
  assert.deepEqual(missing.state.events, ['error']);
});
