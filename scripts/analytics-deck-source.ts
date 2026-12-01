import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { readPageSourceSync } from './page-parts.ts';

const tagAttributes = (tag: string): Map<string, string> => {
  const attributes = new Map<string, string>();
  for (const [, name, quoted, single, bare] of tag.matchAll(
    /\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gu,
  )) {
    attributes.set(name!.toLowerCase(), quoted ?? single ?? bare!);
  }
  return attributes;
};

/** The analytics deck part a `<link>` tag loads as a stylesheet, without a leading `./`. */
export const deckStylesheetPart = (tag: string): string | undefined => {
  const attributes = tagAttributes(tag);
  if (!attributes.get('rel')?.toLowerCase().split(/\s+/u).includes('stylesheet')) return undefined;
  const href = attributes.get('href');
  return href && basename(href).startsWith('analytics-deck-')
    ? href.replace(/^\.\//u, '')
    : undefined;
};

export function readAnalyticsDeck(): string {
  const pages = resolve(import.meta.dirname, '../docs/pages/sdlc-development');
  const html = readPageSourceSync(resolve(pages, 'analytics-process-sdd.html'));
  return html.replace(/<link\b[^>]*>/giu, (tag) => {
    const part = deckStylesheetPart(tag);
    return part ? `<style>${readFileSync(resolve(pages, part), 'utf8')}</style>` : tag;
  });
}
