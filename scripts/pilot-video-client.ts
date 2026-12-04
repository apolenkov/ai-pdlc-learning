import { parsePilotFilm, type Voice } from './pilot-video-manifest.ts';

type Transaction = {
  time: number;
  paused: boolean;
  rate: number;
  caption: string;
  language: Voice;
  fallback: boolean;
};

const data = document.getElementById('course-film-pilot')?.textContent;
const value: unknown = JSON.parse(data ?? 'null');
const options = parsePilotFilm(value);
function mount(video: HTMLVideoElement): void {
  const label = document.createElement('label');
  label.append(document.documentElement.lang === 'he' ? 'שפת שמע ' : 'Audio language ');
  const select = document.createElement('select');
  select.dataset.pilotAudio = '';
  select.add(new Option('English', 'en', true, true));
  select.add(new Option('Русский', 'ru'));
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  label.append(select, status);
  video.before(label);

  const captions = [
    ...video.querySelectorAll<HTMLTrackElement>('track[kind="subtitles"], track[kind="captions"]'),
  ];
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
      status.textContent =
        document.documentElement.lang === 'he' ? ' לא ניתן לטעון את השמע' : ' Could not load audio';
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

const video = document.querySelector(options.selector);
if (video instanceof HTMLVideoElement) mount(video);
