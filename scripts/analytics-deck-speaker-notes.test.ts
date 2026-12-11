import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

import { buildLearningSite } from './build-learning-pages.ts';
import { findChrome } from './find-chrome.ts';
import { serve as serveLearning } from './preview-pages.ts';

const serve = (
  request: Parameters<typeof serveLearning>[1],
  response: Parameters<typeof serveLearning>[2],
  root: string,
) => {
  const rootedRequest = new Proxy(request, {
    get: (target, property, receiver): unknown => {
      if (property === 'url')
        return target.url?.replace(/^\/ai-pdlc-learning-site(?=\/|$)/u, '') || '/';
      return Reflect.get(target, property, receiver);
    },
  });
  return serveLearning(root, rootedRequest, response);
};

await test('speaker notes stay English while navigating all seven deck slides', async (t) => {
  const cache = resolve('.cache');
  await mkdir(cache, { recursive: true });
  const output = await mkdtemp(resolve(cache, 'analytics-deck-speaker-notes-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);

  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  const server = createServer((request, response) => {
    void serve(request, response, output).catch(() => response.writeHead(500).end());
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    const page = await browser.newPage();
    await page.goto(
      `http://127.0.0.1:${address.port}/ai-pdlc-learning-site/en/analytics-process-sdd.html`,
      { waitUntil: 'load' },
    );
    await page.click('#speaker-toggle');
    await page.waitForSelector('#speaker-panel.is-open');

    for (let slide = 1; slide <= 7; slide += 1) {
      await page.waitForFunction(
        (expectedSlide) => {
          const counter = document.querySelector('#counter')?.textContent?.trim();
          return counter === `${String(expectedSlide).padStart(2, '0')} / 07`;
        },
        {},
        slide,
      );
      const notes = await page.$eval('#speaker-panel', (panel) => ({
        title: panel.querySelector('#speaker-title')?.textContent?.trim() ?? '',
        context: panel.querySelector('#speaker-context')?.textContent?.trim() ?? '',
        labels: [...panel.querySelectorAll('.speaker-section h3')].map(
          (label) => label.textContent?.trim() ?? '',
        ),
        fields: [...panel.querySelectorAll('.speaker-section p')].map(
          (field) => field.textContent?.trim() ?? '',
        ),
      }));
      assert.match(notes.title, /^Talk:/u, `slide ${slide} title`);
      assert.doesNotMatch(
        JSON.stringify(notes),
        /[А-Яа-яЁё]/u,
        `slide ${slide} speaker notes should be fully translated: ${JSON.stringify(notes)}`,
      );
      assert.ok(notes.context, `slide ${slide} context is present`);
      assert.equal(notes.labels.length, 4, `slide ${slide} has all speaker-note sections`);
      assert.ok(notes.fields.every(Boolean), `slide ${slide} has all speaker-note fields`);
      if (slide < 7) await page.$eval('button#next', (button) => button.click());
    }
    await page.close();
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
