import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { readLandingVideoManifest } from '../landing-video.ts';
import {
  readVideoManifest,
  verifyVideoAsset,
  type LocalizedCaptionAsset,
} from '../video-manifest.ts';

const exec = promisify(execFile);
const TIME = /^(\d{2}):([0-5]\d):([0-5]\d)\.(\d{3}) --> (\d{2}):([0-5]\d):([0-5]\d)\.(\d{3})$/u;
type Cue = { start: number; end: number; text: string };

const seconds = (hours: string, minutes: string, secondsPart: string, millis: string): number =>
  Number(hours) * 3600 + Number(minutes) * 60 + Number(secondsPart) + Number(millis) / 1000;

const parseCues = (contents: string, path: string): Cue[] =>
  contents
    .trim()
    .split(/\r?\n\s*\r?\n/u)
    .filter((block) => block.trim() !== '' && block.trim() !== 'WEBVTT')
    .map((block, index) => {
      const lines = block.split(/\r?\n/u);
      const timingIndex = lines.findIndex((line) => TIME.test(line));
      assert.ok(timingIndex >= 0, `${path} cue ${index + 1}: invalid or missing timestamp`);
      const match = TIME.exec(lines[timingIndex] ?? '');
      assert.ok(match, `${path} cue ${index + 1}: malformed timestamp`);
      return {
        start: seconds(match[1]!, match[2]!, match[3]!, match[4]!),
        end: seconds(match[5]!, match[6]!, match[7]!, match[8]!),
        text: lines
          .slice(timingIndex + 1)
          .join(' ')
          .replace(/\s+/gu, ' ')
          .trim(),
      };
    });

export const checkVisualChapterBounds = (
  track: string,
  slug: string,
  russian: Cue[],
  english: Cue[],
  chapters: Record<string, unknown>[],
  duration: number,
): void => {
  assert.equal(
    english.length,
    russian.length,
    `${track} (${slug}): cue count differs from Russian source`,
  );
  assert.ok(chapters.length > 0, `${track} (${slug}): no visual chapters`);
  const starts = chapters.map((chapter, index) => {
    assert.ok(
      typeof chapter.start === 'number' && Number.isFinite(chapter.start),
      `${track} (${slug}): visual chapter ${index + 1} has no numeric start`,
    );
    return chapter.start;
  });
  for (let index = 1; index < starts.length; index++)
    assert.ok(
      starts[index]! > starts[index - 1]!,
      `${track} (${slug}): visual chapter ${index + 1} start is not after the previous chapter`,
    );

  const label = (index: number): string => {
    const name = chapters[index]?.chapter ?? chapters[index]?.title;
    return typeof name === 'string' ? name : `#${index + 1}`;
  };
  const tolerance = 0.001;
  let chapterIndex = 0;
  for (const [index, sourceCue] of russian.entries()) {
    while (chapterIndex + 1 < starts.length && sourceCue.start >= starts[chapterIndex + 1]!)
      chapterIndex++;
    const chapterStart = starts[chapterIndex]!;
    const nextStart = starts[chapterIndex + 1];
    const upperBound = nextStart ?? duration;
    const cue = english[index]!;
    const chapterLabel = label(chapterIndex);
    if (cue.start < chapterStart - tolerance)
      assert.fail(
        `${track} (${slug}) cue ${index + 1}: starts at ${cue.start.toFixed(3)} before visual chapter "${chapterLabel}" start boundary ${chapterStart.toFixed(3)} s`,
      );
    if (cue.end > upperBound + tolerance) {
      const boundary =
        nextStart === undefined
          ? `manifest.duration ${duration.toFixed(3)} s after final visual chapter "${chapterLabel}"`
          : `next visual chapter "${label(chapterIndex + 1)}" start boundary ${upperBound.toFixed(3)} s`;
      assert.fail(
        `${track} (${slug}) cue ${index + 1}: ends at ${cue.end.toFixed(3)} past ${boundary}`,
      );
    }
  }
};

const checkTimingBounds = (path: string, cues: Cue[], duration: number): void => {
  let previousStart = -1;
  for (const [index, cue] of cues.entries()) {
    assert.ok(cue.start >= 0, `${path} cue ${index + 1}: negative start`);
    assert.ok(cue.start >= previousStart, `${path} cue ${index + 1}: cues are out of order`);
    assert.ok(cue.end > cue.start, `${path} cue ${index + 1}: empty or negative duration`);
    assert.ok(cue.end <= duration, `${path} cue ${index + 1}: exceeds video duration ${duration}`);
    previousStart = cue.start;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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

const checkCaptionVariant = async (
  videoDir: string,
  caption: LocalizedCaptionAsset,
  duration: number,
): Promise<string | undefined> => {
  const slug = basename(videoDir);
  const baselineFile = `${slug}.en.vtt`;
  const captionPath = join(videoDir, caption.file);
  const bytes = await readFile(captionPath);
  verifyVideoAsset(bytes, caption);
  if (caption.file === baselineFile) return undefined;
  const variantPath = captionPath;
  const basePath = join(videoDir, baselineFile);
  const baselineContents = await readFile(basePath, 'utf8');
  const variant = parseCues(bytes.toString('utf8'), variantPath);
  const baseline = parseCues(baselineContents, basePath);
  assert.equal(
    variant.length,
    baseline.length,
    `${variantPath}: cue count differs from baseline EN captions`,
  );
  for (const [index, cue] of variant.entries())
    assert.equal(
      cue.text,
      baseline[index]?.text,
      `${variantPath} cue ${index + 1}: English text differs from baseline`,
    );
  checkTimingBounds(variantPath, variant, duration);
  const russianPath = join(videoDir, `${slug}.vtt`);
  const russian = parseCues(await readFile(russianPath, 'utf8'), russianPath);
  const chaptersPath = join(videoDir, `${slug}.chapters.json`);
  const chapters = await parsedChapters(chaptersPath);
  checkVisualChapterBounds(variantPath, slug, russian, variant, chapters, duration);
  return variantPath;
};

const checkLocalizedTimingVariant = async (manifestPath: string): Promise<string | undefined> => {
  const raw: unknown = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (!isRecord(raw) || !isRecord(raw.localized) || !isRecord(raw.localized.en)) return undefined;
  const caption = (await readVideoManifest(undefined, { manifest: manifestPath })).localized?.en
    ?.captions;
  if (!caption) return undefined;
  assert.ok(typeof raw.duration === 'number', `${manifestPath}: video duration missing`);
  return checkCaptionVariant(dirname(manifestPath), caption, raw.duration);
};

const parsedChapters = async (path: string): Promise<Record<string, unknown>[]> => {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  assert.ok(Array.isArray(parsed), `${path}: chapters must be an array`);
  return parsed.filter(isRecord);
};

export const checkEnglishTracks = async (
  temporary: string,
  courseFilmTracks: { has(path: string): boolean },
): Promise<void> => {
  const englishTracks = (await exec('git', ['ls-files', '--', '*.en.vtt'])).stdout
    .split('\n')
    .filter((path) => path !== '' && !courseFilmTracks.has(path));
  const manifests = (await exec('git', ['ls-files', '--', 'video/*/video-manifest.json'])).stdout
    .split('\n')
    .filter((path) => path !== '' && path !== 'video/landing-route/video-manifest.json');
  const localizedVariants = new Set<string>();
  const landingManifest = await readLandingVideoManifest();
  const landingCaptions = landingManifest.localized?.en.captions;
  if (landingCaptions) {
    const variant = await checkCaptionVariant(
      'video/landing-route',
      landingCaptions,
      landingManifest.duration,
    );
    if (variant) localizedVariants.add(variant);
  }
  for (const manifest of manifests) {
    const variant = await checkLocalizedTimingVariant(manifest);
    if (variant) localizedVariants.add(variant);
  }
  for (const variant of localizedVariants)
    assert.ok(englishTracks.includes(variant), `${variant}: manifest variant is not in Git`);

  for (const track of englishTracks) {
    if (localizedVariants.has(track)) continue;
    if (track === 'video/landing-route/landing-route.en.vtt') {
      await checkEnglishLandingTrack(track, temporary);
      continue;
    }
    const file = track.split('/').at(-1) ?? '';
    const slug = track.split('/').at(-2) ?? '';
    assert.ok(
      file === `${slug}.en.vtt` || file === `${slug}.chapters.en.vtt`,
      `${track}: English VTT is neither the baseline track nor a manifest-declared variant`,
    );
    const source = track.replace(/\.en\.vtt$/u, '.vtt');
    const english = parseCues(await readFile(track, 'utf8'), track);
    const russian = parseCues(await readFile(source, 'utf8'), source);
    assert.ok(english.length > 0, `${track}: no timed captions`);
    assert.deepEqual(
      english.map(({ start, end }) => [start, end]),
      russian.map(({ start, end }) => [start, end]),
      `${track}: baseline cue timing differs from source`,
    );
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
