export const ROOT: { shared: string; video: string };
export const EXCEPT: Record<string, string[]>;
export const CROSS_FILM: RegExp;
export function films(root?: { shared: string; video: string }): string[];
export function sketchSets(root?: { shared: string; video: string }): Record<string, Record<string, string>>;
export function termsFilms(root?: { shared: string; video: string }): Record<string, string>;
export function filmFiles(root?: { shared: string; video: string }): Record<string, string[]>;
export function shared(root?: { shared: string; video: string }): string[];
export function copies(root?: {
  shared: string;
  video: string;
}): { source: string; target: string; film: string; rel: string }[];
export function drift(root?: { shared: string; video: string }): string[];
export function missing(root?: {
  shared: string;
  video: string;
}): { source: string; target: string; film: string; rel: string }[];
export function stale(root?: { shared: string; video: string }): { film: string; rel: string; target: string }[];
export function prepare(root?: { shared: string; video: string }): {
  written: number;
  removed: number;
  total: number;
  drift: string[];
};
