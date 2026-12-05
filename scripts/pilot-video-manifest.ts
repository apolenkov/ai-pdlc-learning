type Edition = {
  video: string;
  captions: { en: string; ru: string; he: string };
};

type Chapters = { id: string; en: string; he: string };

export type Voice = 'en' | 'ru';
export const defaultCourseVoice = (locale: string): Voice => (locale === 'ru' ? 'ru' : 'en');
export type PilotFilm = {
  selector: string;
  poster: string;
  editions: { ru: Edition; en?: Edition };
  chapters?: Chapters;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isChapters = (value: unknown): value is Chapters =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  /^guide-video-chapters(?:-[a-z0-9-]+)?$/.test(value.id) &&
  typeof value.en === 'string' &&
  typeof value.he === 'string';

function edition(value: unknown): Edition {
  if (!isRecord(value) || typeof value.video !== 'string' || !isRecord(value.captions)) {
    throw new Error('Invalid pilot audio edition');
  }
  const { en, ru, he } = value.captions;
  if (typeof en !== 'string' || typeof ru !== 'string' || typeof he !== 'string') {
    throw new Error('Pilot audio edition must provide RU, EN and HE captions');
  }
  return { video: value.video, captions: { en, ru, he } };
}

export function parsePilotFilm(value: unknown): PilotFilm {
  if (
    !isRecord(value) ||
    typeof value.selector !== 'string' ||
    typeof value.poster !== 'string' ||
    !isRecord(value.editions)
  ) {
    throw new Error('Invalid pilot film');
  }
  const chapters = value.chapters;
  if (chapters !== undefined && !isChapters(chapters)) {
    throw new Error('Invalid pilot chapters');
  }
  const english = value.editions.en === undefined ? undefined : edition(value.editions.en);
  return {
    selector: value.selector,
    poster: value.poster,
    editions: { ru: edition(value.editions.ru), ...(english && { en: english }) },
    ...(chapters && { chapters }),
  };
}

export function parsePilotManifest(text: string): Map<string, PilotFilm> {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value)) throw new Error('Invalid pilot film manifest');
  return new Map(Object.entries(value).map(([name, data]) => [name, parsePilotFilm(data)]));
}
