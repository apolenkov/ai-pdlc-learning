import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import {
  readLocalizedCaptionAsset,
  readVideoManifest,
  sha256,
  verifyVideoAsset,
  type LocalizedCaptionAsset,
  type VideoManifest,
} from './video-manifest.ts';

export const CAPTION_MANIFEST = 'video/captions-delivery-manifest.json';
export const CAPTION_LANGUAGES = ['ru', 'en', 'he'] as const;
export type CaptionLanguage = (typeof CAPTION_LANGUAGES)[number];
export type CaptionFiles = Record<CaptionLanguage, string>;
export type Cue = { start: number; end: number; text: string };
type ScreenCue = Omit<Cue, 'text'> & {
  id: string;
  en: string;
  he: string;
  source: string;
  ru: string;
};
const TRANSLATED_LANGUAGES = ['en', 'he'] as const;
type TranslatedLanguage = (typeof TRANSLATED_LANGUAGES)[number];
type SpeechEdit = { before: string; text: string };
type SpeechEdits = Record<string, Partial<Record<TranslatedLanguage, SpeechEdit>>>;
type Edits = {
  screen: ScreenCue[];
  pairs: Record<string, { ru: string; en: string }>;
  speech: SpeechEdits;
};
type Edition = Record<CaptionLanguage, { file: string; bytes: Buffer }>;
export type CaptionPins = Record<string, Record<CaptionLanguage, LocalizedCaptionAsset>>;

const TIMING = /^(\d{2}:[0-5]\d:[0-5]\d\.\d{3}) --> (\d{2}:[0-5]\d:[0-5]\d\.\d{3})$/u;
const absent = (error: NodeJS.ErrnoException): undefined => {
  if (error.code === 'ENOENT') return undefined;
  throw error;
};
const milliseconds = (value: string): number => {
  const [hours, minutes, seconds] = value.split(':').map(Number);
  return Math.round((hours! * 3600 + minutes! * 60 + seconds!) * 1000);
};
const stamp = (value: number): string => new Date(value).toISOString().slice(11, 23);
const normalize = (value: string): string => value.normalize('NFC').replace(/\s+/gu, ' ').trim();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function readEdits(value: unknown): Edits {
  assert.ok(isRecord(value) && Array.isArray(value.screen), 'Invalid caption edits');
  const rows: unknown[] = value.screen;
  const screen = rows.map((row) => {
    assert.ok(isRecord(row), 'Invalid screen caption');
    const { id, start, end, source, ru, en, he } = row;
    assert.ok(typeof start === 'number' && typeof end === 'number', 'Invalid screen interval');
    assert.ok(typeof id === 'string' && typeof source === 'string', 'Invalid screen identifier');
    assert.ok(
      typeof ru === 'string' && typeof en === 'string' && typeof he === 'string',
      'Invalid screen text',
    );
    return { id, start, end, source, ru, en, he };
  });
  const pairRows: unknown = value.pairs ?? {};
  assert.ok(isRecord(pairRows), 'Invalid speech pairs');
  const pairs = Object.fromEntries(
    Object.entries(pairRows).map(([start, pair]) => {
      assert.ok(
        isRecord(pair) && typeof pair.ru === 'string' && typeof pair.en === 'string',
        'Invalid speech pair',
      );
      return [start, { ru: pair.ru, en: pair.en }];
    }),
  );
  const speechRows: unknown = value.speech ?? {};
  assert.ok(isRecord(speechRows), 'Invalid speech edits');
  const speech: SpeechEdits = Object.fromEntries(
    Object.entries(speechRows).map(([id, row]) => {
      assert.ok(isRecord(row) && Object.keys(row).length > 0, `Invalid speech edit ${id}`);
      const alternatives = Object.entries(row).map(([language, edit]) => {
        assert.ok(
          (language === 'en' || language === 'he') &&
            isRecord(edit) &&
            typeof edit.before === 'string' &&
            normalize(edit.before) &&
            typeof edit.text === 'string' &&
            edit.text.split('\n').every((line) => line.trim()) &&
            !/[\r<>]/u.test(edit.text) &&
            !edit.text.includes('-->'),
          `Invalid speech edit ${id}/${language}`,
        );
        return [language, { before: edit.before, text: edit.text }];
      });
      return [id, Object.fromEntries(alternatives)];
    }),
  );
  return { screen, pairs, speech };
}

export function parseSpeech(contents: string, name: string): Cue[] {
  const [header, ...blocks] = contents.trim().split(/\r?\n\s*\r?\n/u);
  assert.equal(header, 'WEBVTT', name);
  assert.ok(blocks.length > 0, `${name}: no speech cues`);
  return blocks.map((block) => {
    const lines = block.split(/\r?\n/u);
    const index = lines.findIndex((line) => TIMING.test(line));
    const match = index < 0 ? null : TIMING.exec(lines[index]!);
    assert.ok(match && index <= 1 && index < lines.length - 1, `${name}: malformed cue`);
    return {
      start: milliseconds(match[1]!),
      end: milliseconds(match[2]!),
      text: lines.slice(index + 1).join('\n'),
    };
  });
}

export function parseEditionSpeech(contents: string, name: string): Cue[] {
  return parseSpeech(
    contents
      .split(/\r?\n\s*\r?\n/u)
      .filter((block) => !block.startsWith('screen-'))
      .join('\n\n'),
    name,
  );
}

const checkSpeech = (cues: Cue[], duration: number, name: string) => {
  let end = 0;
  for (const cue of cues) {
    assert.ok(
      cue.start >= end && cue.end > cue.start && cue.end <= duration,
      `${name}: invalid time ${stamp(cue.start)}`,
    );
    end = cue.end;
  }
};

const byInterval = (cues: Cue[]) => new Map(cues.map((cue) => [`${cue.start}:${cue.end}`, cue]));

const chapter = (starts: number[], cue: Cue): number => {
  const next = starts.findIndex((start) => start > cue.start);
  const i = (next < 0 ? starts.length : next) - 1;
  assert.ok(
    i >= 0 && (starts[i + 1] === undefined || cue.end <= starts[i + 1]!),
    `Cue crosses chapter at ${stamp(cue.start)}`,
  );
  return i;
};

function pairEnglish(ru: Cue[], en: Cue[], pairs: Edits['pairs'], slug: string): Cue[] {
  const intervals = byInterval(en);
  const used = new Set<Cue>();
  const matched = ru.map((cue) => {
    const alias = pairs?.[String(cue.start)];
    let match: Cue | undefined;
    if (alias) {
      assert.equal(normalize(cue.text), alias.ru, `${slug}: wrong RU anchor ${cue.start}`);
      const candidates = en.filter((candidate) => normalize(candidate.text) === alias.en);
      assert.equal(candidates.length, 1, `${slug}: ambiguous EN anchor ${cue.start}`);
      match = candidates[0];
    } else {
      match = intervals.get(`${cue.start}:${cue.end}`);
    }
    assert.ok(match && !used.has(match), `${slug}: unpaired RU cue ${stamp(cue.start)}`);
    used.add(match);
    return match;
  });
  assert.equal(used.size, en.length, `${slug}: unmatched EN cue`);
  return matched;
}

const rightToLeft = (text: string): string =>
  text
    .split('\n')
    .map((line) => {
      const firstLetter = line.match(/\p{L}/u)?.[0];
      return firstLetter && !/\p{Script=Hebrew}/u.test(firstLetter) ? `\u200f${line}` : line;
    })
    .join('\n');

function applySpeechEdits(
  ru: Cue[],
  tracks: Record<TranslatedLanguage, Cue[]>,
  edits: SpeechEdits,
  slug: string,
): void {
  const indices = new Map(ru.map((cue, index) => [`speech-${cue.start}`, index]));
  for (const [id, alternatives] of Object.entries(edits)) {
    const index = indices.get(id);
    assert.ok(index !== undefined, `${slug}: unknown speech edit ${id}`);
    for (const language of TRANSLATED_LANGUAGES) {
      const edit = alternatives[language];
      if (!edit) continue;
      const cue: Cue = tracks[language][index]!;
      assert.equal(
        normalize(cue.text),
        normalize(edit.before),
        `${slug}: source changed for speech edit ${id}/${language}`,
      );
      tracks[language][index] = { ...cue, text: edit.text };
    }
  }
}

function render(
  speech: Cue[],
  screens: ScreenCue[],
  language: CaptionLanguage,
  duration: number,
): Buffer {
  checkSpeech(speech, duration, language);
  const format = language === 'he' ? rightToLeft : (value: string) => value;
  const rows = speech.map((cue) => ({ ...cue, id: '', timing: '' }));
  if (language !== 'ru') {
    let previousEnd = 0;
    const ids = new Set<string>();
    for (const screen of screens) {
      const { start, end, id, source, ru } = screen;
      assert.ok(
        Number.isInteger(start) &&
          Number.isInteger(end) &&
          start >= previousEnd &&
          end <= duration &&
          end - start >= 1500,
        `Invalid screen time for ${id}`,
      );
      assert.ok(
        /^[a-z0-9-]+$/u.test(id) && !ids.has(id) && source.trim() && ru.trim(),
        `Invalid screen source for ${id}`,
      );
      ids.add(id);
      previousEnd = end;
      const text: string = `${language === 'en' ? 'On screen: ' : 'על המסך: '}${screen[language]}`;
      const lines = text.split('\n');
      assert.ok(
        screen[language].trim() &&
          lines.length <= 2 &&
          lines.every((line) => line.trim() && (language !== 'en' || [...line].length <= 42)) &&
          [...text].length * 1000 <= 20 * (end - start),
        `Invalid screen caption layout or speed for ${id}/${language}`,
      );
      const overlaps = speech.some((cue) => start < cue.end && end > cue.start);
      rows.push({ start, end, text, id: `screen-${id}`, timing: overlaps ? ' line:8%' : '' });
    }
  }
  rows.sort((a, b) => a.start - b.start);
  return Buffer.from(
    `WEBVTT\n\n${rows
      .map(
        ({ start, end, id, text, timing }) =>
          `${id ? `${id}\n` : ''}${stamp(start)} --> ${stamp(end)}${timing}\n${format(text)}\n`,
      )
      .join('\n')}`,
  );
}

export async function buildCaptionEdition(
  root: string,
  manifestFile: string,
  video: Pick<VideoManifest, 'sha256'>,
): Promise<Edition> {
  const folder = resolve(root, dirname(manifestFile));
  const slug = basename(folder);
  const raw = await readVideoManifest(root, { manifest: manifestFile });
  assert.ok(raw.duration, `${slug}: invalid duration`);
  const duration = Math.round(raw.duration * 1000);
  const edits = readEdits(
    JSON.parse(await readFile(resolve(folder, 'captions/step1.json'), 'utf8')),
  );
  assert.ok(
    Array.isArray(edits.screen) && edits.screen.length <= 12,
    `${slug}: too many screen captions`,
  );
  for (const cue of edits.screen) {
    const match = /^(film\/[a-z0-9/_.-]+):(\d+)$/iu.exec(cue.source);
    assert.ok(match && !match[1]!.split('/').includes('..'), `${slug}: invalid screen citation`);
    const html = await readFile(resolve(folder, match[1]!), 'utf8');
    const line = html.split('\n')[Number(match[2]) - 1];
    assert.ok(line?.includes(cue.ru), `${slug}: screen text changed at ${cue.source}`);
  }
  const speechFile = (language: CaptionLanguage) =>
    resolve(folder, `${slug}${language === 'ru' ? '' : `.${language}`}.vtt`);
  const ruBytes = await readFile(speechFile('ru'));
  const ru = parseSpeech(ruBytes.toString(), speechFile('ru'));
  const en = parseSpeech(await readFile(speechFile('en'), 'utf8'), speechFile('en'));
  const he = parseSpeech(await readFile(speechFile('he'), 'utf8'), speechFile('he'));
  assert.deepEqual(
    he.map(({ start, end }) => [start, end]),
    ru.map(({ start, end }) => [start, end]),
    `${slug}: HE timing differs from RU`,
  );
  const paired = pairEnglish(ru, en, edits.pairs, slug);
  const enSource = raw.localized?.en;
  const dubbed = video.sha256 !== raw.sha256;
  let speech = {
    ru,
    en: ru.map((cue, i) => ({ ...cue, text: paired[i]!.text })),
    he,
  };
  if (dubbed) {
    assert.ok(
      enSource?.video?.sha256 === video.sha256 && enSource.captions,
      `${slug}: unknown dub`,
    );
    const dubBytes = await readFile(resolve(folder, enSource.captions.file));
    verifyVideoAsset(dubBytes, enSource.captions);
    const dub = parseSpeech(dubBytes.toString(), enSource.captions.file);
    const chapters: unknown = JSON.parse(
      await readFile(resolve(folder, `${slug}.chapters.json`), 'utf8'),
    );
    assert.ok(Array.isArray(chapters), `${slug}: invalid chapters`);
    const entries: unknown[] = chapters;
    const starts = entries.map((entry) => {
      assert.ok(
        isRecord(entry) && typeof entry.start === 'number',
        `${slug}: invalid chapter start`,
      );
      return Math.round(entry.start * 1000);
    });
    assert.equal(dub.length, ru.length, `${slug}: dub cue count`);
    const used = new Set<Cue>();
    const times = paired.map((cue, index) => {
      const section = chapter(starts, ru[index]!);
      const matches = dub.filter(
        (target) =>
          normalize(target.text) === normalize(cue.text) && chapter(starts, target) === section,
      );
      assert.equal(matches.length, 1, `${slug}: ambiguous dub cue for ${cue.text}`);
      assert.ok(!used.has(matches[0]!), `${slug}: dub cue reused`);
      used.add(matches[0]!);
      return matches[0]!;
    });
    speech = {
      ru: times.map((time, i) => ({ ...time, text: ru[i]!.text })),
      en: times,
      he: times.map((time, i) => ({ ...time, text: he[i]!.text })),
    };
  }
  applySpeechEdits(ru, speech, edits.speech, slug);
  const edition = (language: CaptionLanguage) => ({
    file: `${slug}.${dubbed ? 'en' : 'ru'}-audio.${language}.vtt`,
    bytes: render(speech[language], edits.screen, language, duration),
  });
  return {
    ru: dubbed ? edition('ru') : { file: `${slug}.vtt`, bytes: ruBytes },
    en: edition('en'),
    he: edition('he'),
  };
}

export const pinCaptionEdition = (edition: Edition): CaptionPins[string] => {
  const pin = ({ file, bytes }: Edition[CaptionLanguage]) => ({
    file,
    size: bytes.length,
    sha256: sha256(bytes),
  });
  return { ru: pin(edition.ru), en: pin(edition.en), he: pin(edition.he) };
};

export const readCaptionPins = async (root: string): Promise<CaptionPins | undefined> => {
  const source = await readFile(resolve(root, CAPTION_MANIFEST), 'utf8').catch(absent);
  if (source === undefined) return undefined;
  const parsed: unknown = JSON.parse(source);
  assert.ok(isRecord(parsed), 'Invalid caption delivery manifest');
  return Object.fromEntries(
    Object.entries(parsed).map(([sha, tracks]) => {
      assert.ok(/^[a-f0-9]{64}$/u.test(sha) && isRecord(tracks), 'Invalid caption video digest');
      return [
        sha,
        {
          ru: readLocalizedCaptionAsset(tracks.ru),
          en: readLocalizedCaptionAsset(tracks.en),
          he: readLocalizedCaptionAsset(tracks.he),
        },
      ];
    }),
  );
};

export async function publishCaptionEdition(
  root: string,
  manifestFile: string,
  video: Pick<VideoManifest, 'sha256'>,
  target: string,
): Promise<CaptionFiles | undefined> {
  const catalog = await readCaptionPins(root);
  if (!catalog) return undefined;
  const pins = catalog[video.sha256];
  assert.ok(pins, `Missing caption edition for ${manifestFile}: ${video.sha256}`);
  const edition = await buildCaptionEdition(root, manifestFile, video);
  assert.deepEqual(pinCaptionEdition(edition), pins, `Caption SHA mismatch for ${manifestFile}`);
  await Promise.all(
    CAPTION_LANGUAGES.map((lang) =>
      writeFile(resolve(target, edition[lang].file), edition[lang].bytes),
    ),
  );
  return { ru: edition.ru.file, en: edition.en.file, he: edition.he.file };
}
