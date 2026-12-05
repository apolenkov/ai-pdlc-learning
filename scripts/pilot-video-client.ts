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

function mount(video: HTMLVideoElement, options: PilotFilm): void {
  const hebrew = document.documentElement.lang === 'he';
  const russian = hebrew ? 'רוסית' : 'Russian';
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

  const captions = [
    ...video.querySelectorAll<HTMLTrackElement>('track[kind="subtitles"], track[kind="captions"]'),
  ];
  for (const track of captions) {
    if (track.srclang === 'ru') track.label = russian;
  }
  if (!hebrew) localizeEnglishChapters(video);
  let current: Voice = 'en';
  let transaction: Transaction | undefined;

  function show(language: Voice, activeCaption: string): void {
    const edition = options.editions[language];
    for (const track of captions) {
      const code = track.srclang;
      if (code !== 'en' && code !== 'ru' && code !== 'he') continue;
      track.src = edition.captions[code];
      track.track.mode = track.srclang === activeCaption ? 'showing' : 'disabled';
    }
    video.poster = options.poster;
    video.src = edition.video;
  }

  video.addEventListener('loadedmetadata', () => {
    if (
      !transaction ||
      video.currentSrc !== new URL(options.editions[transaction.language].video, location.href).href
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
      if (
        video.currentSrc !==
        new URL(options.editions[transaction.language].video, location.href).href
      )
        return;
      event.stopImmediatePropagation();
      transaction = { ...transaction, language: current, fallback: true };
      select.value = current;
      status.textContent = hebrew ? ' לא ניתן לטעון את השמע' : ' Could not load audio';
      show(current, transaction.caption);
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
    transaction = { ...state, language, fallback: false };
    show(transaction.language, transaction.caption);
  });

  const language = document.documentElement.lang === 'he' ? 'he' : 'en';
  transaction = {
    time: 0,
    rate: video.playbackRate,
    paused: true,
    caption: language,
    language: 'en',
    fallback: false,
  };
  show('en', language);
}

const data = document.getElementById('course-film-pilot')?.textContent;
const value: unknown = JSON.parse(data ?? 'null');
if (Array.isArray(value)) {
  for (const film of value) {
    const options = parsePilotFilm(film);
    const video = document.querySelector(options.selector);
    if (video instanceof HTMLVideoElement) mount(video, options);
  }
}
