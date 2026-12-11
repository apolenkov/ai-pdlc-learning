import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import test from 'node:test';
import puppeteer, { type Page } from 'puppeteer-core';

import { buildLearningSite } from './build-learning-pages.ts';
import { findChrome } from './find-chrome.ts';
import { serve } from './preview-pages.ts';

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
    new RegExp(`/ai-pdlc-learning-site/${linkLocale}/analytics-process-sdd\\.html$`, 'u'),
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

const assertPreviousSlideClick = async (page: Page): Promise<void> => {
  await page.click('#next');
  await page.waitForFunction(() => document.querySelector('#counter')?.textContent === '02 / 07');
  const previous = await page.$eval('#previous', (button) => {
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, visible: rect.width > 0 && rect.height > 0, hit: button.contains(hit) };
  });
  assert.equal(previous.visible, true, 'Previous must be visible before opening More');
  assert.equal(previous.hit, true, 'Previous must receive a pointer hit at its center');
  await page.mouse.click(previous.x, previous.y);
  await page.waitForFunction(() => document.querySelector('#counter')?.textContent === '01 / 07');
  assert.equal(
    await page.$eval('.site-nav-more', (button) => button.getAttribute('aria-expanded')),
    'false',
  );
};

await test('analytics deck mobile navigation', async (t) => {
  const cache = resolve('.cache');
  await mkdir(cache, { recursive: true });
  const output = await mkdtemp(resolve(cache, 'analytics-deck-language-switch-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  const previousNavigation = process.env.COURSE_NAV;
  try {
    process.env.COURSE_NAV = 'public';
    await buildLearningSite(resolve(output, 'ai-pdlc-learning-site'));
    process.env.COURSE_NAV = 'customdev';
    await buildLearningSite(resolve(output, 'customdev'));
  } finally {
    if (previousNavigation === undefined) delete process.env.COURSE_NAV;
    else process.env.COURSE_NAV = previousNavigation;
  }

  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  const server = createServer((request, response) => {
    void serve(output, request, response).catch(() => response.writeHead(500).end());
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    const page = await browser.newPage();
    const origin = `http://127.0.0.1:${address.port}`;
    await t.test(
      'language menu targets are hit-testable and navigate EN ↔ RU at 375px',
      async () => {
        await page.setViewport({ width: 375, height: 812 });
        await page.goto(`${origin}/ai-pdlc-learning-site/en/analytics-process-sdd.html`, {
          waitUntil: 'load',
        });
        await page.waitForFunction(() => document.documentElement.lang === 'en');
        await assertMenuLinkHit(page, 'en');
        await assertMenuLinkHit(page, 'ru');
      },
    );

    await t.test('Language and More do not overlap in either locale', async () => {
      for (const width of [390, 414, 430, 439])
        for (const locale of ['en', 'ru']) {
          await page.setViewport({ width, height: 844 });
          await page.goto(`${origin}/ai-pdlc-learning-site/${locale}/analytics-process-sdd.html`, {
            waitUntil: 'load',
          });
          assert.deepEqual(
            await coveredTopbarControls(page),
            [],
            `${locale} top bar at ${width}px`,
          );
        }
    });

    for (const width of [390, 439])
      for (const variant of ['ru', 'en', 'customdev']) {
        await t.test(
          `Previous is clickable with More closed in ${variant} at ${width}px`,
          async () => {
            const route = variant === 'customdev' ? variant : `ai-pdlc-learning-site/${variant}`;
            await page.setViewport({ width, height: 844 });
            await page.goto(`${origin}/${route}/analytics-process-sdd.html`, { waitUntil: 'load' });
            assert.equal(Boolean(await page.$('.language-switch')), variant !== 'customdev');
            await assertPreviousSlideClick(page);
          },
        );
      }
    await page.close();
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
