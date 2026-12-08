export interface SynthesisPair {
  mp3: string;
  alignment: string;
}

export interface SynthesisBlock {
  id: string;
  v3: SynthesisPair;
  raw?: SynthesisPair;
  scene?: SynthesisPair;
}

export interface SynthesisFilm {
  name: string;
  blocks: SynthesisBlock[];
}

export interface SynthesisOptions {
  films: SynthesisFilm[];
  synthesize?: boolean;
  overwriteScenes?: boolean;
  force?: boolean;
}

/** true — синтез нужен; ошибка — без флагов есть недостающие блоки или изменённые сцены. */
export const checkSynthesis: (options: SynthesisOptions) => boolean;
