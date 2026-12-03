export type VideoSpec = Readonly<{
  page: string;
  manifest: string;
  vtt: string;
  vttEn?: string;
  chapters: string;
  chaptersEn?: string;
  aria: string;
  ariaEn?: string;
  poster: string;
  steps: boolean;
  playerTitle?: string;
  playerTitleEn?: string;
  extra?: Readonly<{ id: string; anchor: string; goal: string; goalEn?: string }>;
}>;
