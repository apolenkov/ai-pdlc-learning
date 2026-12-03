import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import test from 'node:test';
import puppeteer, { type Page } from 'puppeteer-core';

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
      if (property === 'url') return target.url?.replace(/^\/ai-pdlc-learning(?=\/|$)/u, '') || '/';
      return Reflect.get(target, property, receiver);
    },
  });
  return serveLearning(root, rootedRequest, response);
};

const assertMenuLinkHit = async (page: Page, locale: 'en' | 'ru'): Promise<void> => {
  await page.click('.language-switch summary');
  await page.waitForSelector('.language-switch[open]');
  const linkLocale = locale === 'en' ? 'ru' : 'en';
  const target = await page.$eval(`.language-switch a[lang="${linkLocale}"]`, (link) => {
    const rect = link.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return {
      x,
      y,
      href: link.href,
      hitHref: hit?.closest('a')?.href ?? null,
      bounds: { top: rect.top, bottom: rect.bottom },
    };
  });
  assert.equal(
    target.hitHref,
    target.href,
    `${locale} lower switch target at (${target.x}, ${target.y}) must be the top hit, box ${JSON.stringify(target.bounds)}`,
  );
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    page.mouse.click(target.x, target.y),
  ]);
  await page.waitForFunction(
    (expected) => document.documentElement.lang === expected,
    {},
    linkLocale,
  );
  assert.match(
    page.url(),
    new RegExp(`/ai-pdlc-learning/${linkLocale}/analytics-process-sdd\\.html$`, 'u'),
  );
};

/** Every visible top-bar control must be the top hit at its center and both edges. */
const coveredTopbarControls = (page: Page): Promise<string[]> =>
  page.$$eval(
    '.site-topbar :is(.site-topbar__identity, .site-page-actions) :is(a, button, summary)',
    (controls) =>
      controls
        .filter((control) => {
          const rect = control.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            !control.closest('details:not([open]) > :not(summary)')
          );
        })
        .flatMap((control) => {
          const rect = control.getBoundingClientRect();
          const y = rect.top + rect.height / 2;
          const covered = [rect.left + 3, rect.left + rect.width / 2, rect.right - 3].some((x) => {
            const hit = document.elementFromPoint(x, y);
            return !hit || !(hit === control || control.contains(hit));
          });
          return covered ? [(control.textContent ?? '').trim() || control.className] : [];
        }),
  );

await test('analytics deck language menu lower target is hit-testable and navigates EN ↔ RU at 375px', async (t) => {
  const cache = resolve('.cache');
  await mkdir(cache, { recursive: true });
  const output = await mkdtemp(resolve(cache, 'analytics-deck-language-switch-'));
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
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(
      `http://127.0.0.1:${address.port}/ai-pdlc-learning/en/analytics-process-sdd.html`,
      { waitUntil: 'load' },
    );
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    await assertMenuLinkHit(page, 'en');
    await assertMenuLinkHit(page, 'ru');
    for (const width of [390, 414, 430])
      for (const locale of ['en', 'ru']) {
        await page.setViewport({ width, height: 844 });
        await page.goto(
          `http://127.0.0.1:${address.port}/ai-pdlc-learning/${locale}/analytics-process-sdd.html`,
          { waitUntil: 'load' },
        );
        assert.deepEqual(await coveredTopbarControls(page), [], `${locale} top bar at ${width}px`);
      }
    await page.close();
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
