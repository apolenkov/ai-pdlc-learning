const subtitle = (track: TextTrack): boolean =>
  track.kind === 'subtitles' || track.kind === 'captions';

const declaredDefault = (video: HTMLVideoElement): TextTrack | undefined => {
  const tracks = Array.from(video.textTracks).filter(subtitle);
  const language = video
    .querySelector?.('track[kind="subtitles"][default]')
    ?.getAttribute('srclang');
  return (
    tracks.find((track) => track.language === language) ??
    (tracks.length === 1 ? tracks[0] : undefined)
  );
};

export const bindCaptionTracks = (video: HTMLVideoElement): void => {
  let selected = false;
  const sync = (): void => {
    const active = Array.from(video.textTracks).find(
      (track) => subtitle(track) && track.mode === 'showing',
    );
    if (active) {
      selected = true;
      video.dir = active.language === 'he' ? 'rtl' : 'ltr';
    }
  };
  const useDefault = (): void => {
    const tracks = Array.from(video.textTracks).filter(subtitle);
    if (!selected && tracks.every((track) => track.mode === 'disabled')) {
      const defaultSubtitle = declaredDefault(video);
      if (defaultSubtitle) defaultSubtitle.mode = 'showing';
    }
    sync();
  };
  video.textTracks.addEventListener?.('change', sync);
  sync();
  if (video.readyState >= 1) useDefault();
  else video.addEventListener('loadedmetadata', useDefault, { once: true });
};

export const toggleCaption = (video: HTMLVideoElement): (() => boolean) => {
  const tracks = Array.from(video.textTracks).filter(subtitle);
  let last = declaredDefault(video) ?? tracks[0];
  const activeTrack = () => tracks.find((track) => track.mode === 'showing');
  video.textTracks.addEventListener?.('change', () => {
    last = activeTrack() ?? last;
  });
  return () => {
    const active = activeTrack();
    if (active) {
      last = active;
      active.mode = 'disabled';
    } else if (last) {
      last.mode = 'showing';
    } else {
      return false;
    }
    return true;
  };
};
