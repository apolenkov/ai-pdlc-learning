import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import {
  buildCaptionEdition,
  parseEditionSpeech,
  parseSpeech,
  readCaptionPins,
  type Cue,
} from './caption-delivery.ts';
import { publishedVideos } from './landing-video.ts';
import { readVideoManifest, sha256, verifyVideoAsset } from './video-manifest.ts';

const root = resolve(import.meta.dirname, '..');
const requested = new Set(process.argv.slice(2));
type TimedCharacter = { character: string; start: number; end: number };
type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};
const normalized = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]/gu, '');
const measure = (ms: number) => Math.round(ms * 1000);

const replaceTerms = (characters: TimedCharacter[], terms: [string, string][]) => {
  let out = characters;
  for (const [from, to] of terms) {
    const text = out.map(({ character }) => character).join('');
    const rule = new RegExp(`(?<![\\p{L}\\p{N}])${from}(?![\\p{L}\\p{N}])`, 'giu');
    let offset = 0;
    const updated: TimedCharacter[] = [];
    for (const match of text.matchAll(rule)) {
      const first = match.index;
      const next = first + match[0].length;
      updated.push(...out.slice(offset, first));
      for (const character of to.split('')) {
        updated.push({ character, start: out[first]!.start, end: out[next - 1]!.end });
      }
      offset = next;
    }
    out = updated.concat(out.slice(offset));
  }
  return out.filter(({ character }) => normalized(character));
};

const isTerm = (value: unknown): value is [string, string] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((item: unknown) => typeof item === 'string');

function readAlignment(value: unknown): Alignment {
  assert.ok(value && typeof value === 'object');
  assert.ok('characters' in value && Array.isArray(value.characters));
  assert.ok(
    'character_start_times_seconds' in value && Array.isArray(value.character_start_times_seconds),
  );
  assert.ok(
    'character_end_times_seconds' in value && Array.isArray(value.character_end_times_seconds),
  );
  const characters: unknown[] = value.characters;
  const starts: unknown[] = value.character_start_times_seconds;
  const ends: unknown[] = value.character_end_times_seconds;
  assert.ok(characters.every((c): c is string => typeof c === 'string'));
  assert.ok(starts.every((n): n is number => typeof n === 'number' && Number.isFinite(n)));
  assert.ok(ends.every((n): n is number => typeof n === 'number' && Number.isFinite(n)));
  return { characters, character_start_times_seconds: starts, character_end_times_seconds: ends };
}

async function wordTimeline(folder: string): Promise<TimedCharacter[]> {
  const film = resolve(folder, 'film');
  const index = await readFile(resolve(film, 'index.html'), 'utf8');
  const table: unknown = JSON.parse(await readFile(resolve(film, 'terms.json'), 'utf8'));
  assert.ok(Array.isArray(table), film);
  const terms: unknown[] = table;
  assert.ok(terms.every(isTerm), film);
  const entries: TimedCharacter[] = [];
  for (const tag of index.matchAll(/<audio\b[^>]*>/gu)) {
    const source = tag[0].match(/\bsrc="(assets\/vo\/[^"/]+\.mp3)"/u)?.[1];
    if (!source) continue;
    const offset = Number(tag[0].match(/\bdata-start="([^"]+)"/u)?.[1]);
    assert.ok(Number.isFinite(offset), source);
    const alignPath = source.replace(/\.mp3$/u, '.alignment.json');
    const alignment = readAlignment(JSON.parse(await readFile(resolve(film, alignPath), 'utf8')));
    const {
      characters,
      character_start_times_seconds: starts,
      character_end_times_seconds: ends,
    } = alignment;
    assert.equal(characters.length, starts.length, alignPath);
    assert.equal(characters.length, ends.length, alignPath);
    const timed = characters.flatMap((character, i) =>
      character.split('').map((unit) => ({
        character: unit,
        start: measure(offset + starts[i]!),
        end: measure(offset + ends[i]!),
      })),
    );
    entries.push(...replaceTerms(timed, [...terms, ['ориджин', 'origin']]));
  }
  assert.ok(entries.length, `Missing RU alignment in ${folder}`);
  return entries;
}

function compareRu(cues: Cue[], timeline: TimedCharacter[]) {
  const text = timeline.map(({ character }) => normalized(character)).join('');
  return cues.flatMap((cue, index) => {
    const key = normalized(cue.text);
    assert.ok(key, `Empty normalized cue ${index + 1}`);
    const matches: { start: number; end: number; previousEnd: number; nextStart: number }[] = [];
    for (let i = text.indexOf(key); i >= 0; i = text.indexOf(key, i + 1)) {
      const first = timeline[i]!;
      const last = timeline[i + key.length - 1]!;
      if (Math.abs(first.start - cue.start) <= 1500 && Math.abs(last.end - cue.end) <= 1500)
        matches.push({
          start: first.start,
          end: last.end,
          previousEnd: timeline[i - 1]?.end ?? 0,
          nextStart: timeline[i + key.length]?.start ?? Infinity,
        });
    }
    if (matches.length !== 1)
      return [
        {
          cue: index + 1,
          start: cue.start,
          reason: matches.length === 0 ? 'unmatched' : 'ambiguous',
        },
      ];
    const [word] = matches;
    const startDelta = cue.start - word!.start;
    const endDelta = cue.end - word!.end;
    const includesAllWords = startDelta <= 20 && endDelta >= -20;
    const inAdjacentSilence =
      cue.start >= word!.previousEnd - 20 && cue.end <= word!.nextStart + 20;
    return Math.abs(startDelta) > 300 || Math.abs(endDelta) > 500
      ? [
          {
            cue: index + 1,
            start: cue.start,
            reason: includesAllWords && inAdjacentSilence ? 'reading-hold' : 'timing',
            startDelta,
            endDelta,
          },
        ]
      : [];
  });
}

const pins = await readCaptionPins(root);
const reports = [];
for (const { manifest } of publishedVideos()) {
  const folder = resolve(root, dirname(manifest));
  const film = basename(folder);
  if (requested.size && !requested.has(film)) continue;
  const asset = await readVideoManifest(root, { manifest });
  const ru = parseSpeech(await readFile(resolve(folder, `${film}.vtt`), 'utf8'), film);
  const exceptions = compareRu(ru, await wordTimeline(folder));
  const dub = asset.localized?.en;
  let en: Cue[] = [];
  if (dub?.video && dub.captions) {
    const source = await readFile(resolve(folder, dub.captions.file));
    verifyVideoAsset(source, dub.captions);
    en = parseSpeech(source.toString(), dub.captions.file);
    const edition = await buildCaptionEdition(root, manifest, dub.video);
    for (const { file, bytes } of Object.values(edition)) {
      const output = parseEditionSpeech(bytes.toString(), file);
      const timing = (cues: Cue[]) => cues.map(({ start, end }) => [start, end]);
      assert.deepEqual(
        timing(output),
        timing(en),
        `${film}: ${file} differs from pinned cue times`,
      );
    }
  }
  const sample = (cues: Cue[], language: 'ru' | 'en') =>
    cues
      .map((cue, i) => ({
        cue,
        i,
        seed: sha256(Buffer.from(`1185-v1|${film}|${language}|${cue.start}`)),
      }))
      .sort((a, b) => a.seed.localeCompare(b.seed))
      .slice(0, 10)
      .map(({ cue, i }) => ({ cue: i + 1, start: cue.start }));
  reports.push({
    film,
    ru: {
      total: ru.length,
      alignmentMatched:
        ru.length -
        exceptions.filter((item) => item.reason === 'unmatched' || item.reason === 'ambiguous')
          .length,
      exceptions,
      sample: sample(ru, 'ru'),
    },
    en: {
      total: en.length,
      evidence: en.length ? 'проверено по репликам' : 'русская озвучка',
      sample: sample(en, 'en'),
    },
    pinned: Boolean(pins?.[asset.sha256]) && (!dub?.video || Boolean(pins?.[dub.video.sha256])),
  });
}
assert.ok(reports.length > 0, 'No published films selected');
console.log(JSON.stringify(reports, null, 2));
