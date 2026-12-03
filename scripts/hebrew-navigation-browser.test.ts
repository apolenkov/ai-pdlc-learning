import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test, { type TestContext } from 'node:test';

import puppeteer, { type Browser, type Page } from 'puppeteer-core';

import { findChrome } from './find-chrome.ts';
import { startPreview } from './preview-pages.ts';
import { buildLearningSite } from './build-learning-pages.ts';
import { hebrewDictionary } from './i18n/hebrew/catalogs.ts';
import { findTranslation } from './i18n/core.ts';

const SDD_PRESENTATION = '/he/analytics-process-sdd.html';

const startHarness = async (
  t: TestContext,
): Promise<{ browser: Browser; page: Page; origin: string; siteDir: string }> => {
  const siteDir = await mkdtemp(join(tmpdir(), 'hebrew-navigation-browser-'));
  await buildLearningSite(siteDir);
  t.after(() => rm(siteDir, { recursive: true, force: true }));
  const server = startPreview(siteDir, 0);
  await new Promise<void>((resolveListening, reject) => {
    server.once('listening', resolveListening);
    server.once('error', reject);
  });
  t.after(
    () =>
      new Promise<void>((resolveClose, reject) => {
        server.close((error) => (error ? reject(error) : resolveClose()));
      }),
  );
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(() => browser.close());
  return {
    browser,
    page: await browser.newPage(),
    origin: `http://127.0.0.1:${address.port}`,
    siteDir,
  };
};

const assertExampleNames = async (page: Page, origin: string, path: string): Promise<void> => {
  const heDictionary = hebrewDictionary(path.slice(1), process.cwd());
  await page.goto(origin + '/ru' + path, { waitUntil: 'networkidle0' });
  const ruNames = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>('.step-example button[aria-label]')].map(
      (button) => ({
        aria: button.getAttribute('aria-label'),
        title: button.getAttribute('title'),
      }),
    ),
  );
  assert.ok(ruNames.length > 0, `${path}: expected named example controls in RU`);

  await page.goto(origin + '/he' + path, { waitUntil: 'networkidle0' });
  const heNames = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>('.step-example button[aria-label]')].map(
      (button) => ({
        aria: button.getAttribute('aria-label'),
        title: button.getAttribute('title'),
      }),
    ),
  );
  assert.equal(heNames.length, ruNames.length, `${path}: same example controls in HE`);
  for (const [index, source] of ruNames.entries()) {
    for (const attribute of ['aria', 'title'] as const) {
      const sourceValue = source[attribute];
      const actualValue = heNames[index]![attribute];
      if (sourceValue === null || sourceValue === '') {
        assert.equal(actualValue, sourceValue, `${path} example ${index + 1}: ${attribute}`);
        continue;
      }
      const exact = findTranslation(sourceValue, heDictionary);
      const action = /^Скопировать: ([\s\S]*)$/u.exec(sourceValue);
      const contextual = action && findTranslation(action[1]!, heDictionary);
      const expected = exact ?? (action && contextual ? `העתקה: ${contextual}` : undefined);
      assert.ok(expected, `${path} example ${index + 1}: full HE ${attribute} translation missing`);
      assert.equal(actualValue, expected, `${path} example ${index + 1}: ${attribute}`);
      if (
        action &&
        !/^(?:git|npm|node|openspec|cd|mkdir|touch|cat|test|if|echo|export|source|ls|pwd|printf|curl|jq|rg|grep|find|cp|mv|rm|git\s|npm\s|node\s|openspec\s)/u.test(
          action[1]!,
        )
      )
        assert.match(
          actualValue ?? '',
          /[\u0590-\u05ff]/u,
          `${path} example ${index + 1}: HE text`,
        );
    }
  }
};

const assertCopyState = async (page: Page, origin: string, path: string): Promise<void> => {
  await page.goto(origin + path, { waitUntil: 'networkidle0' });
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.terminal-copy .copy-example[aria-label^="העתקה: "]').length > 0,
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          (window as Window & { __he1171Copied?: string }).__he1171Copied = text;
          return Promise.resolve();
        },
      },
    });
  });
  const target = await page.evaluate(() => {
    const buttons = [
      ...document.querySelectorAll<HTMLButtonElement>('.terminal-copy .copy-example'),
    ];
    const button =
      buttons.find((candidate) =>
        /[А-Яа-яЁё]/u.test(
          candidate.closest('.terminal-copy')?.querySelector('code')?.textContent ?? '',
        ),
      ) ?? buttons[0];
    if (!button) throw new Error('Expected a dynamic copy button');
    const code = button.closest('.terminal-copy')?.querySelector('code');
    if (!code) throw new Error('Expected a code payload for the copy button');
    button.dataset['he1171CopyTarget'] = 'true';
    return { aria: button.getAttribute('aria-label'), payload: code.textContent ?? '' };
  });
  await page.locator('.terminal-copy .copy-example[data-he1171-copy-target="true"]').click();
  await page.waitForFunction(() => {
    const button = document.querySelector(
      '.terminal-copy .copy-example[data-he1171-copy-target="true"]',
    );
    const status = button?.closest('.terminal-copy')?.querySelector('.copy-status');
    return button?.textContent === 'הועתק ✓' && status?.textContent === 'הועתק';
  });
  const actual = await page.evaluate(() => {
    const button = document.querySelector(
      '.terminal-copy .copy-example[data-he1171-copy-target="true"]',
    );
    return {
      aria: button?.getAttribute('aria-label'),
      button: button?.textContent,
      status: button?.closest('.terminal-copy')?.querySelector('.copy-status')?.textContent,
      payload: (window as Window & { __he1171Copied?: string }).__he1171Copied,
    };
  });
  assert.equal(actual.aria, target.aria);
  assert.equal(actual.button, 'הועתק ✓');
  assert.equal(actual.status, 'הועתק');
  assert.equal(actual.payload, target.payload, 'copy must preserve the source command exactly');
};

await test('HE SDD presentation language links hit their real targets at 375px', async (t) => {
  const { page, origin } = await startHarness(t);
  await page.setViewport({ width: 375, height: 900 });

  for (const [locale, expectedPath] of [
    ['en', '/en/analytics-process-sdd.html'],
    ['ru', '/ru/analytics-process-sdd.html'],
    ['he', SDD_PRESENTATION],
  ] as const) {
    await page.goto(origin + SDD_PRESENTATION, { waitUntil: 'networkidle0' });
    await page.locator('details.language-switch > summary').click();
    const hit = await page.evaluate((targetLocale) => {
      const anchor = document.querySelector<HTMLAnchorElement>(
        `.language-switch a[lang="${targetLocale}"]`,
      );
      if (!anchor) throw new Error('Expected a real language-switch anchor');
      const rect = anchor.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hitElement = document.elementFromPoint(x, y);
      const hitAnchor = hitElement?.closest('a');
      return {
        href: new URL(anchor.href).pathname,
        hitPath: hitAnchor instanceof HTMLAnchorElement ? new URL(hitAnchor.href).pathname : null,
        hitTag: hitElement?.tagName ?? null,
        hitClass: hitElement instanceof HTMLElement ? hitElement.className : null,
        x,
        y,
        viewportWidth: innerWidth,
      };
    }, locale);
    assert.equal(hit.viewportWidth, 375);
    assert.equal(hit.href, expectedPath);
    assert.equal(
      hit.hitPath,
      expectedPath,
      `${locale} link center must hit its actual anchor (${JSON.stringify(hit)})`,
    );
    await page.mouse.click(hit.x, hit.y);
    await page.waitForFunction((path) => location.pathname === path, {}, expectedPath);
    assert.equal(new URL(page.url()).pathname, expectedPath);
  }
});

await test('HE dynamic copy aria-labels, mutation translations, and copied command payloads', async (t) => {
  const { page, origin } = await startHarness(t);
  const checkedPages = ['/guides/s4-product.html', '/guides/s4b-legacy.html'];
  for (const path of checkedPages) await assertExampleNames(page, origin, path);
  for (const path of checkedPages) await assertCopyState(page, origin + '/he', path);
  process.stdout.write(
    JSON.stringify({ checkedExamplePages: checkedPages.map((path) => '/he' + path) }, null, 2) +
      '\n',
  );
});
await test('all seven HE presentation speaker notes translate every dynamic field', async (t) => {
  const { page, origin } = await startHarness(t);
  const fieldIds = [
    'speaker-title',
    'speaker-context',
    'speaker-thesis',
    'speaker-copy',
    'speaker-boundary',
    'speaker-transition',
  ];
  const expectedNotes: string[][] = [];
  for (let slide = 1; slide <= 7; slide++) {
    await page.goto(`${origin}${SDD_PRESENTATION}#slide-${slide}`, { waitUntil: 'networkidle0' });
    await page.locator('#speaker-toggle').click();
    await page.waitForFunction(
      (ids) =>
        ids.every((id) => {
          const value = document.getElementById(id)?.textContent?.trim() ?? '';
          return /[\u0590-\u05ff]/u.test(value) && !/[А-Яа-яЁё]/u.test(value);
        }),
      {},
      fieldIds,
    );
    const values = await page.evaluate(
      (ids) => ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? ''),
      fieldIds,
    );
    assert.equal(values.length, 6);
    for (const [index, value] of values.entries()) {
      assert.ok(value.length > 0, `slide ${slide}: ${fieldIds[index]} is empty`);
      assert.match(value, /[\u0590-\u05ff]/u, `slide ${slide}: ${fieldIds[index]} is not Hebrew`);
      assert.doesNotMatch(
        value,
        /[А-Яа-яЁё]/u,
        `slide ${slide}: ${fieldIds[index]} contains Cyrillic`,
      );
    }
    expectedNotes.push(values);
  }
  assert.equal(expectedNotes.length, 7);
  process.stdout.write(
    JSON.stringify(
      {
        presentation: SDD_PRESENTATION,
        dynamicNotes: expectedNotes.length,
        fieldsPerNote: fieldIds,
      },
      null,
      2,
    ) + '\n',
  );
});
