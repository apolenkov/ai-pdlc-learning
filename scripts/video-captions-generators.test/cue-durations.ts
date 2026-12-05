const TIME = /(\d{2}):(\d{2}):(\d{2})\.(\d{3}) --> (\d{2}):(\d{2}):(\d{2})\.(\d{3})/u;

/** Реплики дорожки: время и длительность в секундах. */
export const cuesOf = (track: string): { cue: number; duration: number }[] =>
  track
    .split('\n')
    .flatMap((line) => {
      const found = TIME.exec(line);
      if (found === null) return [];
      const start =
        Number(found[1]) * 3600 +
        Number(found[2]) * 60 +
        Number(found[3]) +
        Number(found[4]) / 1000;
      const end =
        Number(found[5]) * 3600 +
        Number(found[6]) * 60 +
        Number(found[7]) +
        Number(found[8]) / 1000;
      return [{ cue: 0, duration: end - start }];
    })
    .map((cue, index) => ({ ...cue, cue: index + 1 }));
