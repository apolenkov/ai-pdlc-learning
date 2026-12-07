// Gives a film player its source. An MP4 goes straight to the video element, and so does a playlist in
// Safari and on iOS. Other browsers load hls.js from the site, only for a film that needs it: the HLS player
// of Chrome 158 stopped with a demuxer error on separate voices after switching and seeking back.
// An ES module under a .js name: every static host serves that as JavaScript.
export const HLS_LIBRARY = 'hls.min.js';
const HLS_TYPE = 'application/vnd.apple.mpegurl';

/** What this file needs from a video element. */
export type FilmElement = {
  src: string;
  canPlayType(type: string): string;
  querySelector(selector: 'source'): { src: string } | null;
  removeAttribute(name: string): void;
  load(): void;
  dispatchEvent(event: Event): boolean;
};

type Player = {
  loadSource(url: string): void;
  attachMedia(video: FilmElement): void;
  on(event: string, listener: (event: string, data: { fatal: boolean }) => void): void;
  destroy(): void;
};
export type HlsLibrary = {
  new (config: { maxBufferLength: number }): Player;
  isSupported(): boolean;
  Events: { ERROR: string };
};

const requested = new WeakMap<FilmElement, string>();
const players = new WeakMap<FilmElement, Player>();

const isModule = (value: unknown): value is { default: HlsLibrary } =>
  typeof value === 'object' && value !== null && 'default' in value;

const loadFromSite = async (): Promise<HlsLibrary> => {
  const url = new URL(`./${HLS_LIBRARY}`, import.meta.url).href;
  const library: unknown = await import(url);
  if (!isModule(library)) throw new Error('hls.js has no default export');
  return library.default;
};

/** The source this player was last asked to open; with hls.js the element itself holds a blob URL. */
export const filmSource = (video: FilmElement): string | undefined =>
  requested.get(video) ?? (video.src || video.querySelector('source')?.src);

const appleBrowser = (): boolean => globalThis.navigator?.vendor?.startsWith('Apple') === true;

export type FileRequest = (
  url: string,
  init?: { method: string },
) => Promise<{ ok: boolean; text(): Promise<string> }>;

const listed = (playlist: string, base: string): string[] => [
  ...new Set(
    playlist
      .split('\n')
      .map((line) => /URI="([^"]+)"/u.exec(line)?.[1] ?? (line.startsWith('#') ? '' : line.trim()))
      .filter(Boolean)
      .map((name) => new URL(name, base).href),
  ),
];

/**
 * Safari reports nothing when a media file behind a playlist is missing: the player just stays still. So the
 * files are asked for before the playlist is opened, and a missing one is the same error as a missing MP4.
 */
async function filesAnswer(master: string, request: FileRequest): Promise<boolean> {
  const read = async (url: string): Promise<string[]> => {
    const response = await request(url);
    if (!response.ok) throw new Error(url);
    return listed(await response.text(), url);
  };
  try {
    const files = (await Promise.all((await read(master)).map(read))).flat();
    const answers = await Promise.all(files.map((url) => request(url, { method: 'HEAD' })));
    return files.length > 0 && answers.every((answer) => answer.ok);
  } catch {
    return false;
  }
}

export async function setFilmSource(
  video: FilmElement,
  url: string,
  load: () => Promise<HlsLibrary> = loadFromSite,
  apple: () => boolean = appleBrowser,
  request: FileRequest = (target, init) => fetch(target, init),
): Promise<void> {
  requested.set(video, url);
  const previous = players.get(video);
  if (previous) {
    players.delete(video);
    previous.destroy();
  }
  const native = video.canPlayType(HLS_TYPE) !== '';
  if (!new URL(url).pathname.endsWith('.m3u8')) {
    video.src = url;
    return;
  }
  // The element keeps no other film while the files are asked for or the library loads.
  video.removeAttribute('src');
  video.load();
  const fail = () => void video.dispatchEvent(new Event('error'));
  if (native && apple()) {
    const complete = await filesAnswer(url, request);
    if (requested.get(video) !== url) return;
    if (complete) video.src = url;
    else fail();
    return;
  }
  try {
    const Hls = await load();
    if (requested.get(video) !== url) return;
    if (!Hls.isSupported()) {
      if (native) video.src = url;
      else fail();
      return;
    }
    const player = new Hls({ maxBufferLength: 12 });
    players.set(video, player);
    player.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal && players.get(video) === player) fail();
    });
    player.loadSource(url);
    player.attachMedia(video);
  } catch {
    if (requested.get(video) === url) fail();
  }
}
