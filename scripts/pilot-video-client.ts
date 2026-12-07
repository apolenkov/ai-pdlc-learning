import {
  defaultCourseVoice,
  parsePilotFilm,
  type PilotFilm,
  type Voice,
} from './pilot-video-manifest.ts';
import { filmSource, setFilmSource } from './film-source.ts';

type Transaction = {
  time: number;
  paused: boolean;
  rate: number;
  caption: string;
  language: Voice;
  fallback: boolean;
};

function localizeEnglishChapters(video: HTMLVideoElement): void {
  const chapters = video
    .closest('.lesson-video')
    ?.querySelectorAll('[data-chapter] span:last-child');
  for (const title of chapters ?? []) {
    const text = title.textContent;
    const localized = text.replace(/^Часть (?=\d)/, 'Part ').replace(/^Шаг (?=\d)/, 'Step ');
    if (localized !== text) title.textContent = localized;
  }
}

const AUDIO_COPY = {
  en: {
    label: 'Audio language',
    en: 'English',
    ru: 'Russian',
    onlyRu: 'Russian audio only',
    error: 'Could not load audio',
  },
  he: {
    label: 'שפת שמע',
    en: 'English',
    ru: 'רוסית',
    onlyRu: 'שמע ברוסית בלבד',
    error: 'לא ניתן לטעון את השמע',
  },
  ru: {
    label: 'Язык озвучки',
    en: 'Английский',
    ru: 'Русский',
    onlyRu: 'Доступна только русская озвучка',
    error: 'Не удалось загрузить озвучку',
  },
};

function addAudioSelector(
  video: HTMLVideoElement,
  copy: (typeof AUDIO_COPY)['en'],
  initialVoice: Voice,
) {
  const label = document.createElement('label');
  label.append(`${copy.label} `);
  const select = document.createElement('select');
  select.dataset.pilotAudio = '';
  const other = initialVoice === 'ru' ? 'en' : 'ru';
  select.add(new Option(copy[initialVoice], initialVoice, true, true));
  select.add(new Option(copy[other], other));
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  label.append(select, status);
  video.before(label);
  return { select, status };
}

function localizedCaptionTracks(video: HTMLVideoElement, language: keyof typeof AUDIO_COPY) {
  const captions = [
    ...video.querySelectorAll<HTMLTrackElement>('track[kind="subtitles"], track[kind="captions"]'),
  ];
  for (const track of captions) {
    if (track.srclang === 'ru') track.label = AUDIO_COPY[language].ru;
    if (language === 'ru' && track.srclang === 'en') track.label = AUDIO_COPY.ru.en;
  }
  return captions;
}

function configuredVoice(video: HTMLVideoElement, options: PilotFilm, language: string): Voice {
  const source = filmSource(video);
  for (const voice of ['en', 'ru'] as const) {
    const edition = options.editions[voice];
    if (edition && source === new URL(edition.video, document.baseURI).href) return voice;
  }
  return defaultCourseVoice(language);
}

function mount(video: HTMLVideoElement, options: PilotFilm): void {
  const [lang] = document.documentElement.lang.split('-');
  const language = lang === 'he' || lang === 'ru' ? lang : 'en';
  const copy = AUDIO_COPY[language];
  const initialVoice = configuredVoice(video, options, language);
  const captions = localizedCaptionTracks(video, language);
  if (language === 'en') localizeEnglishChapters(video);
  function show(edition: PilotFilm['editions']['ru'], activeCaption: string): void {
    for (const track of captions) {
      const code = track.srclang;
      if (code !== 'en' && code !== 'ru' && code !== 'he') continue;
      const source = new URL(edition.captions[code], document.baseURI).href;
      if (track.src !== source) track.src = source;
      track.track.mode = code === activeCaption ? 'showing' : 'disabled';
    }
    video.poster = options.poster;
    const source = new URL(edition.video, document.baseURI).href;
    if (filmSource(video) !== source) void setFilmSource(video, source).catch(() => {});
  }

  const english = options.editions.en;
  if (!english) {
    const available = document.createElement('p');
    available.dataset.pilotAudioAvailability = 'ru';
    available.textContent = copy.onlyRu;
    video.before(available);
    show(options.editions.ru, language);
    return;
  }
  const editions = { en: english, ru: options.editions.ru };
  const { select, status } = addAudioSelector(video, copy, initialVoice);

  let current: Voice = initialVoice;
  let transaction: Transaction | undefined;

  video.addEventListener('loadedmetadata', () => {
    if (
      !transaction ||
      filmSource(video) !== new URL(editions[transaction.language].video, location.href).href
    )
      return;
    const { time, paused, rate, caption, language } = transaction;
    transaction = undefined;
    current = language;
    select.value = language;
    video.currentTime = Math.min(time, video.duration);
    video.playbackRate = rate;
    for (const track of captions)
      track.track.mode = track.srclang === caption ? 'showing' : 'disabled';
    if (!paused) void video.play().catch(() => {});
  });

  video.addEventListener(
    'error',
    (event) => {
      if (!transaction || transaction.fallback) return;
      if (filmSource(video) !== new URL(editions[transaction.language].video, location.href).href)
        return;
      event.stopImmediatePropagation();
      transaction = { ...transaction, language: current, fallback: true };
      select.value = current;
      status.textContent = ` ${copy.error}`;
      show(editions[current], transaction.caption);
    },
    true,
  );

  select.addEventListener('change', () => {
    const caption = captions.find((track) => track.track.mode === 'showing')?.srclang ?? '';
    const state = transaction ?? {
      time: video.currentTime,
      paused: video.paused,
      rate: video.playbackRate,
      caption,
    };
    status.textContent = '';
    const language = select.value;
    if (language !== 'en' && language !== 'ru') return;
    if (!transaction && language === current) return;
    transaction = { ...state, language, fallback: false };
    show(editions[language], transaction.caption);
  });

  const initial = editions[initialVoice];
  // The lesson player leaves a playlist to this script, so its first source is not a switch.
  const source = filmSource(video);
  const untouched = !source && initial.video.endsWith('.m3u8');
  if (!untouched && source !== new URL(initial.video, document.baseURI).href) {
    transaction = {
      time: 0,
      rate: video.playbackRate,
      paused: true,
      caption: language,
      language: initialVoice,
      fallback: false,
    };
  }
  show(initial, language);
}

const data = (
  document.getElementById('course-film-editions') ?? document.getElementById('course-film-pilot')
)?.textContent;
const value: unknown = JSON.parse(data ?? 'null');
if (Array.isArray(value)) {
  for (const film of value) {
    const options = parsePilotFilm(film);
    const video = document.querySelector(options.selector);
    if (video instanceof HTMLVideoElement) mount(video, options);
  }
}
