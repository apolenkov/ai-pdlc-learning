import { parsePilotFilm, type PilotFilm, type Voice } from './pilot-video-manifest.ts';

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

function addAudioSelector(video: HTMLVideoElement, hebrew: boolean, russian: string) {
  const label = document.createElement('label');
  label.append(hebrew ? 'שפת שמע ' : 'Audio language ');
  const select = document.createElement('select');
  select.dataset.pilotAudio = '';
  select.add(new Option('English', 'en', true, true));
  select.add(new Option(russian, 'ru'));
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  label.append(select, status);
  video.before(label);
  return { select, status };
}

function mount(video: HTMLVideoElement, options: PilotFilm): void {
  const hebrew = document.documentElement.lang === 'he';
  const russian = hebrew ? 'רוסית' : 'Russian';
  const language = hebrew ? 'he' : 'en';
  const captions = [
    ...video.querySelectorAll<HTMLTrackElement>('track[kind="subtitles"], track[kind="captions"]'),
  ];
  for (const track of captions) {
    if (track.srclang === 'ru') track.label = russian;
  }
  if (!hebrew) localizeEnglishChapters(video);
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
    if (configuredSource() !== source) video.src = source;
  }

  const configuredSource = () => video.src || video.querySelector('source')?.src;
  const english = options.editions.en;
  if (!english) {
    const available = document.createElement('p');
    available.dataset.pilotAudioAvailability = 'ru';
    available.textContent = hebrew ? 'שמע ברוסית בלבד' : 'Russian audio only';
    video.before(available);
    show(options.editions.ru, language);
    return;
  }
  const editions = { en: english, ru: options.editions.ru };
  const { select, status } = addAudioSelector(video, hebrew, russian);

  let current: Voice = 'en';
  let transaction: Transaction | undefined;

  video.addEventListener('loadedmetadata', () => {
    if (
      !transaction ||
      video.currentSrc !== new URL(editions[transaction.language].video, location.href).href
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
      if (video.currentSrc !== new URL(editions[transaction.language].video, location.href).href)
        return;
      event.stopImmediatePropagation();
      transaction = { ...transaction, language: current, fallback: true };
      select.value = current;
      status.textContent = hebrew ? ' לא ניתן לטעון את השמע' : ' Could not load audio';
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

  if (configuredSource() !== new URL(english.video, document.baseURI).href) {
    transaction = {
      time: 0,
      rate: video.playbackRate,
      paused: true,
      caption: language,
      language: 'en',
      fallback: false,
    };
  }
  show(english, language);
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
