import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { readLandingVideoManifest } from '../landing-video.ts';
import { readVideoManifest, verifyVideoAsset } from '../video-manifest.ts';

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

const checkLocalizedTimingVariant = async (manifestPath: string): Promise<string | undefined> => {
  const rawManifest: unknown = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (!isRecord(rawManifest)) return undefined;
  const localized = rawManifest.localized;
  if (!isRecord(localized) || !isRecord(localized.en) || !isRecord(localized.en.captions))
    return undefined;
  const manifest = await readVideoManifest(undefined, { manifest: manifestPath });
  const caption = manifest.localized?.en?.captions;
  if (!caption) return undefined;
  const videoDir = dirname(manifestPath);
  const slug = videoDir.split('/').at(-1) ?? '';
  const baselineFile = `${slug}.en.vtt`;
  const captionPath = join(videoDir, caption.file);
  const bytes = await readFile(captionPath);
  verifyVideoAsset(bytes, caption);
  if (caption.file === baselineFile) {
    if (slug === 'landing-route')
      assert.equal(
        caption.file,
        'landing-route.en.vtt',
        'landing dub must select its 17-cue EN track',
      );
    return undefined;
  }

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
  assert.ok(typeof rawManifest.duration === 'number', `${manifestPath}: video duration missing`);
  checkTimingBounds(variantPath, variant, rawManifest.duration);
  return variantPath;
};

const parsedChapters = async (path: string): Promise<Record<string, unknown>[]> => {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  assert.ok(Array.isArray(parsed), `${path}: chapters must be an array`);
  return parsed.filter(isRecord);
};

export const checkEnglishTracks = async (temporary: string): Promise<void> => {
  const englishTracks = (await exec('git', ['ls-files', '--', '*.en.vtt'])).stdout
    .split('\n')
    .filter((path) => path !== '');
  const manifests = (await exec('git', ['ls-files', '--', 'video/*/video-manifest.json'])).stdout
    .split('\n')
    .filter((path) => path !== '' && path !== 'video/landing-route/video-manifest.json');
  const localizedVariants = new Set<string>();
  const landingCaptions = (await readLandingVideoManifest()).localized?.en.captions.file;
  if (landingCaptions && landingCaptions !== 'landing-route.en.vtt')
    localizedVariants.add(join('video/landing-route', landingCaptions));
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
