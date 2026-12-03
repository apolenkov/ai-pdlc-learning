import assert from 'node:assert/strict';
import test from 'node:test';

import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';

import { findChrome } from './find-chrome.ts';
import { translateHtml } from './i18n/html.ts';

declare global {
  interface Window {
    CourseCopyButtons: { mountCopyButtons: () => void };
    copiedText?: string;
  }
}

const dictionary = {
  'Напиши краткий план.': 'Write a short plan.',
  'Прочитай файл и проверь путь `docs/intent.md`.':
    'Read the file and check the path `docs/intent.md`.',
};

await test('only explicitly marked prompt and template content translates, and Copy uses the translated text', async (t) => {
  const html = translateHtml(
    '<pre data-i18n-pre="prompt"><code>Напиши краткий план.</code></pre>' +
      '<pre id="command"><code>git status --short</code></pre>' +
      '<code data-i18n-inline="prompt">Прочитай файл и проверь путь `docs/intent.md`.</code>' +
      '<code id="literal">Напиши краткий план.</code>',
    'en',
    dictionary,
  );
  assert.match(html, /<pre data-i18n-pre="prompt"><code>Write a short plan\.<\/code><\/pre>/u);
  assert.match(html, /<pre id="command"><code>git status --short<\/code><\/pre>/u);
  assert.match(
    html,
    /<code data-i18n-inline="prompt">Read the file and check the path `docs\/intent\.md`\.<\/code>/u,
  );
  assert.match(html, /<code id="literal">Напиши краткий план\.<\/code>/u);

  const runtimeBundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['scripts/i18n/runtime-entry.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    write: false,
  });
  const copyBundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['docs/pages/sdlc-development/guides/renderer/copy-buttons.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    globalName: 'CourseCopyButtons',
    write: false,
  });
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<html lang="en"><body>' +
      '<div class="step-example"><button class="copy-example">Copy</button>' +
      '<pre data-i18n-pre="template"><code>Напиши краткий план.</code></pre>' +
      '<span class="copy-status" role="status"></span></div>' +
      '<pre id="command"><code>git status --short</code></pre>' +
      '</body></html>',
  );
  await page.evaluate((translations) => {
    window.courseEnglishDictionary = translations;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string): Promise<void> => {
          window.copiedText = text;
          return Promise.resolve();
        },
      },
    });
  }, dictionary);
  await page.addScriptTag({ content: runtimeBundle.outputFiles[0]!.text });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-i18n-pre="template"]')?.textContent === 'Write a short plan.',
  );
  await page.addScriptTag({ content: copyBundle.outputFiles[0]!.text });
  await page.evaluate(() => window.CourseCopyButtons.mountCopyButtons());
  await page.click('.copy-example');
  await page.waitForFunction(() => window.copiedText === 'Write a short plan.');
  assert.equal(await page.$eval('#command', (node) => node.textContent), 'git status --short');
});
