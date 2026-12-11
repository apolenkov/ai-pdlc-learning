import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import puppeteer, { type Page } from 'puppeteer-core';
import { addGuideVideos, GUIDE_VIDEO_DIR, GUIDE_VIDEOS, readVideoManifest } from './guide-video.ts';
import { findChrome } from './find-chrome.ts';
import { serve as serveLearning } from './preview-pages.ts';
import { buildLearningSite } from './build-learning-pages.ts';
import { SUPPORTED_LOCALES } from './bilingual-locales.ts';
import { assertLessonLayout } from './course-mobile-listings.ts';

const siteLocaleCodes = SUPPORTED_LOCALES.map(({ code }) => code);
const sourceRoute = (file: string): string =>
  file.replace(new RegExp(`^(?:${siteLocaleCodes.join('|')})/`, 'u'), '');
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

const pageUrl = (port: number, file: string): string =>
  `http://127.0.0.1:${port}/ai-pdlc-learning-site/${file}`;

const navigationProblems = (): string[] => {
  const errors: string[] = [];
  if (document.documentElement.scrollWidth > innerWidth + 1)
    errors.push('page horizontal overflow');
  const nav = document.querySelector<HTMLElement>('[data-global-nav]')!;
  if (nav.scrollWidth > nav.clientWidth + 1) errors.push('navigation horizontal overflow');
  for (const counter of nav.querySelectorAll<HTMLElement>('.counter'))
    if (!counter.checkVisibility()) errors.push('counter is hidden');
  const controls = [...nav.querySelectorAll<HTMLElement>('a, button, summary, .counter')]
    .filter((el) => el.checkVisibility())
    .map((el) => {
      const rect = el.getBoundingClientRect();
      const box = {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      };
      // Scroll strips clip offscreen controls; compare their painted portions.
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const clip = parent.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/u.test(style.overflowX) || style.contain.includes('paint')) {
          box.left = Math.max(box.left, clip.left);
          box.right = Math.min(box.right, clip.right);
        }
        if (/(auto|scroll|hidden|clip)/u.test(style.overflowY) || style.contain.includes('paint')) {
          box.top = Math.max(box.top, clip.top);
          box.bottom = Math.min(box.bottom, clip.bottom);
        }
      }
      if (
        el.matches('.counter') &&
        (box.left > rect.left + 1 ||
          box.right < rect.right - 1 ||
          box.top > rect.top + 1 ||
          box.bottom < rect.bottom - 1 ||
          el.scrollWidth > el.clientWidth + 1)
      )
        errors.push(`counter is clipped: ${el.textContent?.trim()}`);
      return { label: el.textContent?.trim(), box };
    })
    .filter(({ box }) => box.right > box.left && box.bottom > box.top);
  for (const [i, a] of controls.entries()) {
    if (a.box.left < -1 || a.box.right > innerWidth + 1)
      errors.push(`outside viewport: ${a.label}`);
    for (const b of controls.slice(i + 1))
      if (
        Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
        Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1
      )
        errors.push(`overlap: ${a.label} / ${b.label}`);
  }
  return errors;
};

const trackResourceFailures = (page: Page): string[] => {
  const failures: string[] = [];
  page.on('response', (response) => {
    if (['stylesheet', 'script'].includes(response.request().resourceType()) && !response.ok())
      failures.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) => {
    if (['stylesheet', 'script'].includes(request.resourceType())) failures.push(request.url());
  });
  return failures;
};

const assertNoviceLinkOpensPreparation = async (page: Page): Promise<void> => {
  await page.click('.level-choice details:first-child > summary');
  await page.click('.level-choice a[href="#course-prereq"]');
  const heading = await page.waitForSelector('section.card--prep:target > h2:first-child', {
    visible: true,
  });
  assert.ok(heading && (await heading.isIntersectingViewport()));
};

const assertExpandedMenu = async (page: Page, file: string, width: number): Promise<void> => {
  assert.equal(
    await page.$$eval(
      '.site-page-actions a, .site-page-actions button, .site-page-actions summary, .site-page-actions .counter',
      (controls) =>
        controls.every((el) => {
          const box = el.getBoundingClientRect();
          const nav = el.closest('nav')!.getBoundingClientRect();
          return (
            !el.checkVisibility() ||
            (box.left >= nav.left &&
              box.right <= nav.right &&
              box.top >= nav.top &&
              box.bottom <= nav.bottom)
          );
        }),
    ),
    true,
    `${file} at ${width}: expanded menu exposes every page control`,
  );
  const homeRoutes = new Set([
    'index.html',
    ...siteLocaleCodes.map((locale) => `${locale}/index.html`),
  ]);
  await page.focus(
    homeRoutes.has(file) ? '[data-nav-item="help"]' : '[data-global-nav] .site-catalog-return',
  );
  await page.keyboard.press('Escape');
  assert.deepEqual(
    await page.$eval('.site-nav-more', (el) => ({
      expanded: el.getAttribute('aria-expanded'),
      navigation: el.closest('nav')!.getAttribute('data-expanded'),
      focused: document.activeElement === el,
    })),
    { expanded: 'false', navigation: 'false', focused: true },
    `${file} at ${width}: Escape closes More and restores focus`,
  );
};

const lessonFilmAvailability = async (t: TestContext): Promise<Map<string, boolean>> => {
  const localFilms = new Set(await readdir(GUIDE_VIDEO_DIR));
  const filmPages = new Map<string, boolean>();
  for (const spec of GUIDE_VIDEOS) {
    if (spec.extra) continue;
    const manifest = await readVideoManifest(undefined, spec);
    const missing = new Set<string>();
    for (const locale of SUPPORTED_LOCALES) {
      const audioLocale = 'videoLocale' in locale ? locale.videoLocale : undefined;
      const file =
        audioLocale === 'en'
          ? (manifest.localized?.en?.video?.file ?? manifest.file)
          : manifest.file;
      const available = Boolean(audioLocale) && localFilms.has(file);
      filmPages.set(`${locale.code}/${spec.page}`, available);
      if (audioLocale && !available) missing.add(file);
    }
    for (const file of missing)
      await t.test(`${spec.page}: #lesson-video (${file})`, {
        skip: `local film missing: ${file}`,
      });
  }
  return filmPages;
};

const assertMobileFrame = async (page: Page, file: string, width: number): Promise<void> => {
  if (width > 480) return;
  const frame = await page.$eval('.site-topbar', (nav) => {
    const main = document.querySelector('main');
    const content =
      [...(main?.children ?? [])].find(
        (child) =>
          child.getClientRects().length > 0 && getComputedStyle(child).visibility !== 'hidden',
      ) ?? main;
    return {
      bottom: nav.getBoundingClientRect().bottom,
      contentTop: content?.getBoundingClientRect().top,
      deck: nav.classList.contains('deck-topbar') || nav.classList.contains('site-topbar--deck'),
    };
  });
  const limit = frame.deck ? 64 : 124;
  assert.ok(
    frame.bottom <= limit,
    `${file} at ${width}: resting header ends at ${frame.bottom}px, limit ${limit}px`,
  );
  if (!frame.deck) {
    if (frame.contentTop === undefined)
      throw new Error(`${file} at ${width}: page has visible main content`);
    assert.ok(
      frame.contentTop >= frame.bottom,
      `${file} at ${width}: content starts at ${frame.contentTop}px under the ${frame.bottom}px header`,
    );
  }
};

const assertDeckNavigation = async (
  page: Page,
  file: string,
  width: number,
  failures: string[],
): Promise<void> => {
  await page.click('#next');
  await page.waitForFunction(() =>
    document.querySelector('#counter')?.textContent?.startsWith('02 /'),
  );
  failures.push(
    ...(await page.evaluate(navigationProblems)).map(
      (problem) => `${file} at ${width}, after Next: ${problem}`,
    ),
  );
  await page.keyboard.press('Home');
  await page.waitForFunction(() =>
    document.querySelector('#counter')?.textContent?.startsWith('01 /'),
  );
  failures.push(
    ...(await page.evaluate(navigationProblems)).map(
      (problem) => `${file} at ${width}, after returning to the first slide: ${problem}`,
    ),
  );
};

await test('built course: navigation geometry and expanded More at all supported widths', async (t) => {
  await mkdir('.cache', { recursive: true });
  const output = await mkdtemp(resolve('.cache/mobile-geometry-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);
  const filmPages = await lessonFilmAvailability(t);
  for (const locale of SUPPORTED_LOCALES)
    if ('videoLocale' in locale)
      await addGuideVideos(
        resolve(output, locale.code),
        true,
        undefined,
        locale.videoLocale,
        output,
      );

  // CI runs Chromium inside the runner container as root. Find/launch before opening the server.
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
    const files = (await readdir(output, { recursive: true })).filter((name) =>
      name.endsWith('.html'),
    );
    let checked = 0;
    const geometryFailures: string[] = [];
    for (const file of filmPages.keys())
      assert.ok(files.includes(file), `missing lesson page: ${file}`);
    for (const file of files) {
      const route = sourceRoute(file);
      const html = await readFile(resolve(output, file), 'utf8');
      if (!filmPages.has(file) && !html.includes('data-global-nav')) continue;
      checked++;
      const page = await browser.newPage();
      const failures = trackResourceFailures(page);
      await page.goto(pageUrl(address.port, file), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewport({ width, height: 1000 });
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => done(undefined))),
        );
        await assertLessonLayout(page, file, route, width, filmPages.get(file) === true);
        assert.deepEqual(failures, [], `${file}: CSS/JS must load`);
        assert.equal(
          await page.$eval('.site-topbar', (el) => getComputedStyle(el).position),
          'fixed',
          file,
        );
        await assertMobileFrame(page, file, width);
        for (const expanded of [false, true]) {
          const more = await page.$('.site-nav-more');
          const visible = more && (await more.isVisible());
          if (expanded && !visible) continue;
          if (expanded) {
            await more!.click();
            await page
              .waitForFunction(
                () =>
                  document.querySelector('[data-global-nav]')?.getAttribute('data-expanded') ===
                  'true',
                { timeout: 1000 },
              )
              .catch(() => geometryFailures.push(`${file} at ${width}: More did not open`));
          }
          const problems = await page.evaluate(navigationProblems);
          assert.deepEqual(
            problems.filter((problem) => problem.startsWith('counter')),
            [],
            `${file} at ${width}, expanded=${expanded}: entire counter must remain visible`,
          );
          geometryFailures.push(
            ...problems.map((problem) => `${file} at ${width}, expanded=${expanded}: ${problem}`),
          );
          if (!expanded && route === 'analytics-process-sdd.html') {
            await assertDeckNavigation(page, file, width, geometryFailures);
          }
          if (expanded) await assertExpandedMenu(page, file, width);
        }
      }
      if (route === 'guides/p2-git.html') await assertNoviceLinkOpensPreparation(page);
      assert.deepEqual(failures, [], `${file}: CSS/JS must load`);
      await page.close();
    }
    assert.deepEqual(geometryFailures, []);
    assert.ok(checked > 0, 'built pages with shared navigation must be checked');
    console.log(`Checked ${checked} built pages at five widths, including visible More menus`);
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
