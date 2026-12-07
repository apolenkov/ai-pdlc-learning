import assert from 'node:assert/strict';
import test from 'node:test';

import { markdownTargets, siteMarkdownLinks } from './markdown-links.ts';

const sample = [
  'See [one](a.md) and [two](dir/b.en.md#part), [site](https://example.com/c.md).',
  'A [titled](t.md "Title") link, an [angle](<u.md>) link and [see][ref].',
  'Code `[x](skip.md)` is not a link.',
  '```',
  '[y](skip-too.md)',
  '```',
  '~~~',
  '[z](skip-tilde.md)',
  '~~~',
  '[anchor](#top), [page](page.html), [other](z.en.mdx).',
  '',
  '[ref]: r.en.md#frag',
].join('\n');

await test('markdownTargets takes links to Markdown files and skips code, URLs and anchors', () => {
  assert.deepEqual(markdownTargets(sample), ['a.md', 'dir/b.en.md', 't.md', 'u.md', 'r.en.md']);
});

await test('siteMarkdownLinks renames the links to *.en.md outside code and nothing else', () => {
  const site = siteMarkdownLinks(sample);
  assert.equal(
    site,
    sample
      .replace('(dir/b.en.md#part)', '(dir/b.md#part)')
      .replace('[ref]: r.en.md#frag', '[ref]: r.md#frag'),
  );
  assert.deepEqual(markdownTargets(site), ['a.md', 'dir/b.md', 't.md', 'u.md', 'r.md']);
});

await test('siteMarkdownLinks keeps URLs, code and look-alike names', () => {
  const text = [
    '[u](https://example.com/a.en.md) [d](/abs/a.en.md#x) [m](a.en.md.md) [e](a.en.md/b.html)',
    '````',
    '[k](a.en.md)',
    '```',
    '[k](b.en.md)',
    '````',
  ].join('\n');
  assert.equal(siteMarkdownLinks(text), text);
});
