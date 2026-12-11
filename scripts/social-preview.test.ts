import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { planLearningSite } from './build-learning-pages.ts';
import { addSocialPreview, SITE_URL } from './social-preview.ts';

const page =
  '<html><head><title>A · B</title></head><body><p class="catalog-lede">Lede <b>text</b>.</p></body></html>';

await test('the preview tags come from the page title and lede, with absolute https URLs', () => {
  const html = addSocialPreview(page);
  assert.match(html, /<meta property="og:title" content="A · B">/u);
  assert.match(html, /<meta property="og:description" content="Lede text\.">/u);
  assert.match(html, new RegExp(`<meta property="og:url" content="${SITE_URL}">`, 'u'));
  assert.match(html, /og:image" content="https:\/\/[^"]+\/og-cover\.png"/u);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/u);
  assert.ok(html.indexOf('og:title') < html.indexOf('</head>'));
});

await test('entities in the page are decoded once, then escaped for the attribute', () => {
  const html = addSocialPreview(
    '<head><title>A &amp; B</title></head><p class="catalog-lede">&laquo;x&raquo; "q"</p>',
  );
  assert.match(html, /og:title" content="A &amp; B"/u);
  assert.match(html, /og:description" content="«x» &quot;q&quot;"/u);
});

await test('a page without a lede fails instead of publishing an empty preview', () => {
  assert.throws(() => addSocialPreview('<head><title>A</title></head>'), /lede/u);
});

await test('the built landing carries the tags and ships a 1200x627 cover under 5 MB', async () => {
  process.env['COURSE_NAV'] = 'public';
  const plan = await planLearningSite();
  const index = plan.find((entry) => entry.path === 'index.html');
  assert.ok(index && 'content' in index);
  assert.match(index.content, /<title>PDLC Map · AI PDLC Learning<\/title>/u);
  assert.match(index.content, /<html\b[^>]*lang="en"[^>]*dir="ltr"/u);
  assert.match(
    index.content,
    /og:image" content="https:\/\/apolenkov\.github\.io\/ai-pdlc-learning-site\/og-cover-en\.png"/u,
  );
  assert.match(index.content, /og:image:width" content="1200"/u);
  const cover = plan.find((entry) => entry.path === 'og-cover-en.png');
  assert.ok(cover && 'from' in cover);
  const bytes = await readFile(cover.from);
  assert.ok(bytes.length < 5_000_000);
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 627);
});
