import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { SiteEntry } from '../../bilingual-routes.ts';
import { examplePagePath, renderExamplePage } from '../../example-pages.ts';

export type HebrewIntentTemplateEntries = {
  sourcePages: { path: string; content: string }[];
  downloads: SiteEntry[];
};

const templates = [
  {
    source: 'examples/credit-calculator-intents/intent-template',
    caption:
      'תבנית קצרה להגדרת כוונה לקורס הניתוח: הכנת "מדוע משנים את התהליך", שלב "נסחו את כוונת השינוי".',
  },
  {
    source: 'examples/intent-plan/intent-template',
    caption: 'תבנית הכוונה לקורס "כוונה ותוכנית".',
  },
] as const;

/** Render Hebrew-authored examples and expose the same source as the downloadable Markdown asset. */
export const hebrewIntentTemplateEntries = async (
  root: string,
  placeHtml: (html: string, relativeHome: string) => string,
): Promise<HebrewIntentTemplateEntries> => {
  const sourcePages: HebrewIntentTemplateEntries['sourcePages'] = [];
  const downloads: SiteEntry[] = [];

  for (const { source, caption } of templates) {
    const markdown = await readFile(
      resolve(root, 'docs/pages/sdlc-development/guides', `${source}.he.md`),
      'utf8',
    );
    const page = examplePagePath(`${source}.md`);
    const depth = source.split('/').length - 1;
    sourcePages.push({
      path: `guides/${page}`,
      content: placeHtml(
        renderExamplePage(markdown, `${source}.md`, '../'.repeat(depth), caption, 'he'),
        '../'.repeat(depth + 1),
      ),
    });
    downloads.push({ path: `he/guides/${source}.md`, content: markdown });
  }

  return { sourcePages, downloads };
};
