const subtitle = (track: TextTrack): boolean =>
  track.kind === 'subtitles' || track.kind === 'captions';

export const bindCaptionDirection = (video: HTMLVideoElement): void => {
  const sync = (): void => {
    const active = Array.from(video.textTracks).find(
      (track) => subtitle(track) && track.mode === 'showing',
    );
    if (active) video.dir = active.language === 'he' ? 'rtl' : 'ltr';
  };
  video.textTracks.addEventListener?.('change', sync);
  sync();
};

export const toggleCaption = (video: HTMLVideoElement): (() => boolean) => {
  const tracks = Array.from(video.textTracks).filter(subtitle);
  let last =
    tracks.find(
      (track) =>
        track.language === video.querySelector?.('track[default]')?.getAttribute('srclang'),
    ) ?? tracks[0];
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
