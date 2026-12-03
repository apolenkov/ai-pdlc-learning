import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import puppeteer, { type Page } from 'puppeteer-core';

import { buildLearningSite } from './build-learning-pages.ts';
import { findChrome } from './find-chrome.ts';
import { hebrewDictionary } from './i18n/hebrew/catalogs.ts';
import { normalizeTranslationText } from './i18n/core.ts';
import { startPreview } from './preview-pages.ts';

declare global {
  interface Window {
    __hebrewPreCopies: string[];
  }
}

const ROUTES = [
  'guides/d1-delivery.html',
  'guides/s4-product.html',
  'guides/s4a-new.html',
  'guides/p4-metarepository.html',
  'corporate-resources.html',
] as const;

const meaningfulText = (value: string): string =>
  value.replace(/^\r?\n/u, '').replace(/\r?\n$/u, '');

type VariantSnapshot = {
  marker: string | null;
  text: string;
  direction: string;
  variant: 'preview' | 'full';
  ariaHidden: string | null;
  hasCode: boolean;
};

type ExampleSnapshot = {
  variants: VariantSnapshot[];
  fullText: string;
  copyText: string;
  copyButtonId: string;
  copyButtonCount: number;
};

const openPage = async (page: Page, url: string): Promise<void> => {
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForFunction(
    () =>
      document.body.dataset.stage === 'metarepo' ||
      document.querySelector('#guide-content > *, #ai-access-request-template') !== null,
  );
};

const installClipboardRecorder = async (page: Page): Promise<void> => {
  await page.evaluateOnNewDocument(() => {
    window.__hebrewPreCopies = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          window.__hebrewPreCopies.push(text);
          return Promise.resolve();
        },
      },
    });
  });
};

const exampleGroups = async (page: Page): Promise<ExampleSnapshot[]> =>
  page.$$eval<
    '.step-example, .terminal-copy, .resource-card__request',
    [],
    (containers: Element[]) => ExampleSnapshot[]
  >('.step-example, .terminal-copy, .resource-card__request', (containers) =>
    containers.flatMap((container, index): ExampleSnapshot[] => {
      const full = container.querySelector<HTMLPreElement>('pre:not(.example-preview)');
      if (!full) return [];
      const id = `hebrew-pre-copy-${index}`;
      const copyButton =
        container.querySelector<HTMLButtonElement>('.copy-example, .copy-request') ??
        (full.id
          ? document.querySelector<HTMLButtonElement>(`.copy-request[data-copy="#${full.id}"]`)
          : null);
      if (!copyButton) throw new Error(`No copy button for marked block ${full.id || index}`);
      copyButton.id = id;
      const copyButtonCount = container.querySelectorAll('.copy-example, .copy-request').length;
      const variants = [...container.querySelectorAll<HTMLPreElement>('pre')]
        .filter((pre) => pre.matches('.example-preview') || pre === full)
        .map((pre) => ({
          marker: pre.getAttribute('data-i18n-pre'),
          text: pre.textContent ?? '',
          direction: getComputedStyle(pre).direction,
          variant: pre.matches('.example-preview') ? ('preview' as const) : ('full' as const),
          ariaHidden: pre.getAttribute('aria-hidden'),
          hasCode: pre.querySelector('code') !== null,
        }));
      return [
        {
          variants,
          fullText: full.textContent ?? '',
          copyText: full.querySelector('code')?.textContent ?? full.textContent ?? '',
          copyButtonId: id,
          copyButtonCount,
        },
      ];
    }),
  );

const verifyVariants = (
  route: (typeof ROUTES)[number],
  index: number,
  sourceGroup: ExampleSnapshot,
  translatedGroup: ExampleSnapshot,
  dictionary: Record<string, string>,
  fullTranslation: string,
): void => {
  assert.equal(
    translatedGroup.variants.length,
    sourceGroup.variants.length,
    `${route}: preview/full variants for group ${index}`,
  );
  for (const [variantIndex, sourceVariant] of sourceGroup.variants.entries()) {
    const translatedVariant: VariantSnapshot | undefined = translatedGroup.variants[variantIndex];
    assert.ok(translatedVariant, `${route}: translated variant ${index}.${variantIndex}`);
    assert.ok(
      sourceVariant.marker === 'prompt' || sourceVariant.marker === 'template',
      `${route}: Russian ${sourceVariant.variant} ${index} has its marker`,
    );
    assert.equal(
      translatedVariant.marker,
      sourceVariant.marker,
      `${route}: marker ${index}.${variantIndex}`,
    );
    assert.equal(
      translatedVariant.direction,
      'rtl',
      `${route}: RTL direction ${index}.${variantIndex}`,
    );
    if (sourceVariant.variant === 'preview') {
      assert.equal(sourceVariant.ariaHidden, 'true', `${route}: source preview ${index} is hidden`);
      assert.equal(translatedVariant.ariaHidden, 'true', `${route}: preview ${index} is hidden`);
      assert.equal(
        sourceVariant.hasCode,
        false,
        `${route}: source preview ${index} has no code child`,
      );
      assert.equal(
        translatedVariant.hasCode,
        false,
        `${route}: preview ${index} has no code child`,
      );
    }
    const expected =
      sourceVariant.variant === 'preview'
        ? (dictionary[normalizeTranslationText(sourceVariant.text)] ??
          meaningfulText(fullTranslation).split('\n').slice(0, 12).join('\n') + '\n…')
        : fullTranslation;
    assert.equal(
      meaningfulText(translatedVariant.text),
      meaningfulText(expected),
      `${route}: catalog text ${index}.${variantIndex}`,
    );
  }
};

const verifyRoute = async (
  route: (typeof ROUTES)[number],
  sourcePage: Page,
  hebrewPage: Page,
): Promise<void> => {
  const [source, translated] = await Promise.all([
    exampleGroups(sourcePage),
    exampleGroups(hebrewPage),
  ]);
  assert.equal(translated.length, source.length, `${route}: example group count`);
  assert.equal(
    await hebrewPage.$eval('html', (node) => node.getAttribute('dir')),
    'rtl',
    `${route}: Hebrew document direction`,
  );
  const dictionary = hebrewDictionary(route, process.cwd());
  const keyedGroups = source.flatMap((group, index) => {
    const expected = dictionary[normalizeTranslationText(group.fullText)];
    const p4Template =
      route === 'guides/p4-metarepository.html' && group.fullText.includes('# EXP-001:');
    if (p4Template) assert.ok(expected, `${route}: full EXP-001 template is a catalog key`);
    return expected === undefined ? [] : [{ group, index, expected }];
  });
  assert.ok(keyedGroups.length > 0, `${route}: expected catalog-backed prompt/template groups`);

  for (const [copyIndex, keyed] of keyedGroups.entries()) {
    const { group: sourceGroup, index } = keyed;
    const translatedGroup = translated[index];
    assert.ok(translatedGroup, `${route}: translated group ${index}`);
    verifyVariants(route, index, sourceGroup, translatedGroup, dictionary, keyed.expected);
    assert.equal(
      translatedGroup.copyButtonCount,
      1,
      `${route}: one copy button for group ${index}`,
    );
    assert.equal(
      sourceGroup.copyButtonCount,
      1,
      `${route}: one source copy button for group ${index}`,
    );
    assert.equal(
      translatedGroup.variants.some(({ variant }) => variant === 'preview'),
      sourceGroup.variants.some(({ variant }) => variant === 'preview'),
      `${route}: preview exists with the same full block ${index}`,
    );
    const selector = `#${translatedGroup.copyButtonId}`;
    await hebrewPage.$eval(selector, (button) => {
      for (let parent = button.parentElement; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
    });
    try {
      await hebrewPage.click(selector);
      await hebrewPage.waitForFunction(
        (count) => window.__hebrewPreCopies.length >= count,
        { timeout: 4000 },
        copyIndex + 1,
      );
    } catch (error) {
      throw new Error(`${route}: clipboard action for block ${index}`, { cause: error });
    }
    assert.equal(
      await hebrewPage.evaluate(() => window.__hebrewPreCopies.at(-1)),
      translatedGroup.copyText,
      `${route}: copy button for block ${index}`,
    );
  }
  if (route === 'guides/p4-metarepository.html') {
    for (const [index, sourceGroup] of source.entries()) {
      if (dictionary[normalizeTranslationText(sourceGroup.fullText)] !== undefined) continue;
      const translatedGroup = translated[index];
      assert.ok(translatedGroup, `${route}: protected P4 group ${index}`);
      assert.equal(
        translatedGroup.fullText,
        sourceGroup.fullText,
        `${route}: protected code ${index}`,
      );
      assert.ok(
        sourceGroup.variants.every(({ marker }) => marker === null),
        `${route}: source P4 code and commands stay unmarked ${index}`,
      );
      assert.ok(
        translatedGroup.variants.every(({ marker }) => marker === null),
        `${route}: P4 code and commands remain unmarked ${index}`,
      );
    }
  }
};

await test('Hebrew prompt and template blocks match their full catalog entries and copy correctly', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'hebrew-pre-browser-'));
  await buildLearningSite(output);
  const server = startPreview(output, 0);
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(async () => {
    await browser.close();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(output, { recursive: true, force: true });
  });

  for (const route of ROUTES) {
    const sourcePage = await browser.newPage();
    const hebrewPage = await browser.newPage();
    await installClipboardRecorder(hebrewPage);
    await openPage(sourcePage, `http://127.0.0.1:${address.port}/ru/${route}`);
    await openPage(hebrewPage, `http://127.0.0.1:${address.port}/he/${route}`);

    await verifyRoute(route, sourcePage, hebrewPage);
    await sourcePage.close();
    await hebrewPage.close();
  }
});
