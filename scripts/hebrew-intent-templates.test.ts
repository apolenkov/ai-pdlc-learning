import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { hebrewIntentTemplateEntries } from './i18n/hebrew/intent-templates.ts';

const root = process.cwd();
const read = (path: string) => readFile(path, 'utf8');

await test('Hebrew template downloads and rendered example pages use the same checked-in sources', async () => {
  const { sourcePages, downloads } = await hebrewIntentTemplateEntries(root, (html) => html);
  const cases = [
    {
      name: 'examples/credit-calculator-intents/intent-template',
      heading: 'תבנית קצרה להגדרת כוונה בקורס ניתוח הדרישות',
      assertions: [
        /data-i18n-pre="template"/u,
        /# כוונה: &lt;איזו תוצאה האדם צריך&gt;/u,
        /יוזם: &lt;מי יאשר את הבעיה ואת התשובות&gt;/u,
        /## גבולות/u,
        /## שאלות פתוחות/u,
      ],
    },
    {
      name: 'examples/intent-plan/intent-template',
      heading: 'תבנית intent.md לשלב ״כוונה ותוכנית״',
      assertions: [
        /מצב: טיוטה/u,
        /ערך בסיס:/u,
        /תוכנית שינויים/u,
        /aria-label="תוכנית שינויים: גלילה אופקית"/u,
        /change-1/u,
      ],
    },
  ];

  assert.equal(downloads.length, cases.length);
  assert.equal(sourcePages.length, cases.length);
  for (const item of cases) {
    const sourcePath = `docs/pages/sdlc-development/guides/${item.name}.he.md`;
    const markdown = await read(sourcePath);
    const download = downloads.find((entry) => entry.path === `he/guides/${item.name}.md`);
    assert.ok(download && 'content' in download, item.name);
    assert.equal(download.content, markdown, item.name);

    const page = sourcePages.find((entry) => entry.path === `guides/${item.name}.html`);
    assert.ok(page, item.name);
    assert.ok(page.content.includes(`<h1>${item.heading}</h1>`), item.name);
    assert.match(page.content, /href="intent-template\.md" download/u, item.name);
    for (const assertion of item.assertions) assert.match(page.content, assertion, item.name);
  }
});
