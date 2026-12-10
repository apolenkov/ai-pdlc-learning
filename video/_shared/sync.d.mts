export const EXCEPT: Record<string, string[]>;
export const CROSS_FILM: RegExp;
export function films(): string[];
export function sketchSets(): Record<string, Record<string, string>>;
export function termsFilms(): Record<string, string>;
export function shared(): string[];
export function copies(): { source: string; target: string; film: string; rel: string }[];
export function drift(): string[];
export function missing(): { source: string; target: string; film: string; rel: string }[];
