import assert from 'node:assert/strict';
import test from 'node:test';

import puppeteer from 'puppeteer-core';
import { build } from 'esbuild';

import { findChrome } from './find-chrome.ts';

declare global {
  interface Window {
    CourseRuntime: typeof import('./i18n/runtime.ts');
  }
}

await test('English runtime translates initial and later UI while preserving commands', async (t) => {
  const bundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['scripts/i18n/runtime-entry.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    write: false,
  });
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(() => browser.close());

  const page = await browser.newPage();
  await page.setContent(`<!doctype html>
    <html lang="en"><head></head><body>
      <p id="initial">Read the next step</p>
      <button id="button" aria-label="Open example" data-label="Read the next step">Open example</button>
      <button id="command-label" aria-label="Скопировать: git status --short">Copy command</button>
      <pre id="command"><code>npm test</code></pre>
      <svg id="diagram"><title>Example diagram</title><text x="5" y="10">Read the next step</text></svg>
    </body></html>`);
  await page.evaluate(() => {
    window.courseEnglishDictionary = {
      'Read the next step': 'Continue to the next step',
      Скопировать: 'Copy',
      'Open example': 'Open the example',
      'Example diagram': 'English diagram',
      'npm test': 'run the tests',
      'A later message': 'English later message',
      'English later message': 'A later message',
      'A later action': 'English later action',
      'A late diagram label': 'English diagram label',
      'Russian page title': 'English page title',
    };
  });
  await page.addScriptTag({ content: bundle.outputFiles[0]!.text });

  assert.equal(
    await page.$eval('#initial', (node) => node.textContent),
    'Continue to the next step',
  );
  assert.equal(await page.$eval('#button', (node) => node.textContent), 'Open the example');
  assert.equal(
    await page.$eval('#button', (node) => node.getAttribute('aria-label')),
    'Open the example',
  );
  assert.equal(
    await page.$eval('#button', (node) => node.getAttribute('data-label')),
    'Continue to the next step',
  );
  assert.equal(
    await page.$eval('#command-label', (node) => node.getAttribute('aria-label')),
    'Copy: git status --short',
  );
  assert.equal(await page.$eval('#command', (node) => node.textContent), 'npm test');
  assert.equal(await page.$eval('#diagram title', (node) => node.textContent), 'English diagram');
  assert.equal(
    await page.$eval('#diagram text', (node) => node.textContent),
    'Continue to the next step',
  );

  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = '<p id="dialog-copy">A later message</p>';
    document.body.append(dialog);
    document.querySelector('#button')?.setAttribute('aria-label', 'A later action');
    document.querySelector('#initial')!.firstChild!.textContent = 'Read the next step';
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.textContent = 'A late diagram label';
    document.querySelector('#diagram')?.append(label);
  });
  await page.waitForFunction(() => {
    return (
      document.querySelector('#dialog-copy')?.textContent === 'English later message' &&
      document.querySelector('#button')?.getAttribute('aria-label') === 'English later action' &&
      document.querySelector('#initial')?.textContent === 'Continue to the next step' &&
      document.querySelector('#diagram text:last-child')?.textContent === 'English diagram label'
    );
  });
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 80)));
  assert.equal(
    await page.$eval('#dialog-copy', (node) => node.textContent),
    'English later message',
  );
  await page.evaluate(() => {
    document.title = 'Russian page title · AI PDLC Learning';
  });
  await page.waitForFunction(() => document.title === 'English page title · AI PDLC Learning');

  assert.equal(await page.$eval('#command', (node) => node.textContent), 'npm test');
  assert.equal(await page.$eval('#command code', (node) => node.textContent), 'npm test');
});

await test('English runtime translates a dynamic copy label through the page dictionary', async (t) => {
  const bundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['scripts/i18n/runtime-entry.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    write: false,
  });
  const browser = await puppeteer.launch({ executablePath: await findChrome(), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<html lang="en"><body><button id="copy" aria-label="Скопировать: Label from the dictionary">Copy</button></body></html>',
  );
  await page.evaluate(() => {
    window.courseEnglishDictionary = {
      Скопировать: 'Copy',
      'Label from the dictionary': 'Translated label',
    };
  });
  await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
  assert.equal(
    await page.$eval('#copy', (node) => node.getAttribute('aria-label')),
    'Copy: Translated label',
  );
});

await test('runtime accepts another locale without running English rules on Russian pages', async (t) => {
  const bundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['scripts/i18n/runtime.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    globalName: 'CourseRuntime',
    write: false,
  });
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(() => browser.close());

  const russianPage = await browser.newPage();
  await russianPage.setContent(
    '<html lang="ru"><body><p id="copy">Read the next step</p></body></html>',
  );
  await russianPage.addScriptTag({ content: bundle.outputFiles[0]!.text });
  await russianPage.evaluate(() => {
    window.CourseRuntime.installRuntimeTranslation(
      { 'Read the next step': 'Localized sample' },
      document,
      { locale: 'en' },
    );
  });
  assert.equal(await russianPage.$eval('#copy', (node) => node.textContent), 'Read the next step');

  const alternatePage = await browser.newPage();
  await alternatePage.setContent(
    '<html lang="he"><body><p id="copy">Read the next step</p>' +
      '<button id="dynamic-label">Play video</button>' +
      '<p id="dynamic">На этом шаге вы провели меньше минуты, на всём маршруте — меньше минуты. ' +
      'Время хранится только в этом браузере и никуда не отправляется; считается, пока вкладка на экране.</p></body></html>',
  );
  await alternatePage.addScriptTag({ content: bundle.outputFiles[0]!.text });
  await alternatePage.evaluate(() => {
    window.courseEnglishDictionary = { 'Read the next step': 'English default text' };
    window.CourseRuntime.installRuntimeTranslation();
    window.CourseRuntime.installRuntimeTranslation(
      { 'Read the next step': 'Localized sample' },
      document,
      {
        locale: 'he',
        translateDynamicText: (value) =>
          value.startsWith('Ролик 3:58 · ') ? 'Clip 3:58 · Localized title' : undefined,
      },
    );
    document
      .querySelector('#dynamic-label')
      ?.setAttribute('aria-label', 'Ролик 3:58 · Русское название');
  });
  assert.equal(await alternatePage.$eval('#copy', (node) => node.textContent), 'Localized sample');
  await alternatePage.waitForFunction(
    () =>
      document.querySelector('#dynamic-label')?.getAttribute('aria-label') ===
      'Clip 3:58 · Localized title',
  );
  assert.equal(
    await alternatePage.$eval('#dynamic-label', (node) => node.getAttribute('aria-label')),
    'Clip 3:58 · Localized title',
  );
  assert.equal(
    await alternatePage.$eval('#dynamic', (node) => node.textContent),
    'На этом шаге вы провели меньше минуты, на всём маршруте — меньше минуты. ' +
      'Время хранится только в этом браузере и никуда не отправляется; считается, пока вкладка на экране.',
    'English-only generated text rules do not run for other locales',
  );
});

await test('English runtime translates a marked prompt whose text a page enhancement split', async (t) => {
  const bundle = await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['scripts/i18n/runtime-entry.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    write: false,
  });
  const browser = await puppeteer.launch({ executablePath: await findChrome(), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  // The site wraps "--" in a nobr span, so the prompt arrives as several text nodes.
  await page.setContent(
    '<html lang="en"><body><pre id="prompt" data-i18n-pre="prompt"><code>Сравни git diff main...HEAD <span class="nobr-flag">--</span> spec.md и остановись.</code></pre><p id="after">Готово</p></body></html>',
  );
  await page.evaluate(() => {
    window.courseEnglishDictionary = {
      'Сравни git diff main...HEAD -- spec.md и остановись.':
        'Compare git diff main...HEAD -- spec.md and stop.',
      Готово: 'Done',
    };
  });
  await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
  assert.equal(
    await page.$eval('#prompt', (node) => node.textContent),
    'Compare git diff main...HEAD -- spec.md and stop.',
  );
  assert.equal(await page.$eval('#after', (node) => node.textContent), 'Done');
});
