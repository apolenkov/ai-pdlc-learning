import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const TIME = /(\d{2}):([0-5]\d):([0-5]\d)\.(\d{3}) --> (\d{2}):([0-5]\d):([0-5]\d)\.(\d{3})/u;
const timingsOf = (track: string): string[] =>
  track.split('\n').flatMap((line) => (TIME.test(line) ? [line.trim()] : []));

const checkEnglishLandingTrack = async (track: string, temporary: string): Promise<void> => {
  const source = 'video/landing-route';
  const copyRoot = join(temporary, 'landing-route');
  const film = join(copyRoot, 'film');
  const copies = [
    `${source}/landing-route.en.vtt`,
    `${source}/landing-route.chapters.json`,
    `${source}/film/scenes.json`,
    `${source}/film/tools/make-en-vtt.mjs`,
    ...Array.from(
      { length: 5 },
      (_, index) =>
        `${source}/film/assets/vo-en/scene-${String(index + 1).padStart(2, '0')}.alignment.json`,
    ),
  ];
  for (const path of copies) {
    const target = join(copyRoot, path.slice(source.length + 1));
    await mkdir(dirname(target), { recursive: true });
    await cp(path, target);
  }
  await exec(process.execPath, [join(film, 'tools/make-en-vtt.mjs')], { cwd: film });
  assert.equal(
    await readFile(join(copyRoot, 'landing-route.en.vtt'), 'utf8'),
    await readFile(track, 'utf8'),
    `${track}: English captions differ from the dub character alignment`,
  );
};

const parsedChapters = async (path: string): Promise<Record<string, unknown>[]> => {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  assert.ok(Array.isArray(parsed), `${path}: chapters must be an array`);
  return parsed.filter(
    (chapter: unknown): chapter is Record<string, unknown> =>
      typeof chapter === 'object' && chapter !== null && !Array.isArray(chapter),
  );
};

export const checkEnglishTracks = async (temporary: string): Promise<void> => {
  const englishTracks = (await exec('git', ['ls-files', '--', '*.en.vtt'])).stdout
    .split('\n')
    .filter((path) => path !== '');
  for (const track of englishTracks) {
    if (track === 'video/landing-route/landing-route.en.vtt') {
      await checkEnglishLandingTrack(track, temporary);
      continue;
    }
    const source = track.replace(/\.en\.vtt$/u, '.vtt');
    const englishTimings = timingsOf(await readFile(track, 'utf8'));
    const sourceTimings = timingsOf(await readFile(source, 'utf8'));
    assert.ok(englishTimings.length > 0, `${track}: no timed captions`);
    assert.deepEqual(englishTimings, sourceTimings, `${track}: cue timing differs from source`);
  }

  const englishChapterFiles = (await exec('git', ['ls-files', '--', '*.chapters.en.json'])).stdout
    .split('\n')
    .filter((path) => path !== '');
  for (const track of englishChapterFiles) {
    const source = track.replace(/\.chapters\.en\.json$/u, '.chapters.json');
    const english = await parsedChapters(track);
    const russian = await parsedChapters(source);
    assert.equal(english.length, russian.length, `${track}: chapter count differs`);
    for (const [index, chapter] of english.entries()) {
      const original = russian[index];
      assert.ok(
        typeof chapter.title === 'string' && chapter.title.trim() !== '',
        `${track} #${index}: title`,
      );
      for (const field of ['n', 'start', 'titleStart', 'speechStart', 'end'])
        assert.equal(
          chapter[field],
          original?.[field],
          `${track} #${index}: ${field} timing differs`,
        );
    }
  }
};
