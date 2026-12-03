import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { GUIDE_VIDEOS } from './guide-video.ts';
import { buildLearningSite } from './build-learning-pages.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const text = (file: string) => readFile(file, 'utf8');

const isChapter = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && 'title' in value;

const chapterList = async (path: string): Promise<Record<string, unknown>[]> => {
  const parsed: unknown = JSON.parse(await text(path));
  assert.ok(Array.isArray(parsed) && parsed.every(isChapter), path);
  return parsed;
};

const captions = (source: string) =>
  source
    .trim()
    .split(/\r?\n\r?\n/u)
    .filter((block) => block.includes('-->'))
    .map((block) => {
      const lines = block.split(/\r?\n/u);
      const time = lines.findIndex((line) => line.includes('-->'));
      return { header: lines.slice(0, time + 1), value: lines.slice(time + 1).join(' ') };
    });

await test('every published Hebrew track preserves the original cue and chapter timing', async () => {
  const films = [
    ...GUIDE_VIDEOS,
    {
      vtt: 'video/landing-route/landing-route.vtt',
      chapters: 'video/landing-route/landing-route.chapters.json',
    },
  ];
  const landing = 'video/landing-route/landing-route.chapters';
  const chapterCues = captions(await text(landing + '.vtt'));
  const translatedCues = captions(await text(landing + '.he.vtt'));
  assert.deepEqual(
    translatedCues.map(({ header }) => header),
    chapterCues.map(({ header }) => header),
  );
  assert.ok(translatedCues.every(({ value }) => /[א-ת]/u.test(value)));
  for (const film of films) {
    const original = captions(await text(film.vtt));
    const hebrew = captions(await text(film.vtt.replace(/\.vtt$/u, '.he.vtt')));
    assert.deepEqual(
      hebrew.map((cue) => cue.header),
      original.map((cue) => cue.header),
      film.vtt,
    );
    assert.ok(
      hebrew.every((cue) => /[א-ת]/u.test(cue.value)),
      film.vtt,
    );
    const ru = await chapterList(film.chapters);
    const he = await chapterList(film.chapters.replace(/\.json$/u, '.he.json'));
    assert.equal(he.length, ru.length);
    for (const [index, chapter] of he.entries()) {
      const source = ru[index]!;
      assert.deepEqual(chapter, { ...source, title: chapter.title, chapter: chapter.chapter });
      assert.ok(typeof chapter.title === 'string' && chapter.title.length > 0);
      if (typeof source.title === 'string' && /[А-Яа-яЁё]/u.test(source.title)) {
        assert.match(chapter.title, /[א-ת]/u, film.chapters);
      }
    }
  }
});

await test('the normal build serves Hebrew at each content route with reciprocal language links', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'hebrew-course-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);
  const pages = (await readdir(join(output, 'ru'), { recursive: true })).filter((file) =>
    file.endsWith('.html'),
  );
  let contentPages = 0;
  for (const page of pages) {
    const ru = await text(join(output, 'ru', page));
    if (ru.includes('http-equiv="refresh"')) continue;
    contentPages += 1;
    const he = await text(join(output, 'he', page));
    assert.match(ru, /hreflang="he"/u, page);
    assert.match(he, /<html[^>]*lang="he"[^>]*dir="rtl"/u, page);
    assert.match(he, /lang="he" aria-current="page"/u, page);
    assert.match(he, /hreflang="ru"/u, page);
    assert.match(he, /<title>[^<]*[א-ת][^<]*<\/title>/u, page);
    assert.match(he, /property="og:locale" content="he_IL"/u, page);
    assert.deepEqual(
      he.match(/<pre\b[^>]*>[\s\S]*?<\/pre>/giu),
      ru.match(/<pre\b[^>]*>[\s\S]*?<\/pre>/giu),
      page,
    );
  }
  assert.ok(contentPages > 0);
});
