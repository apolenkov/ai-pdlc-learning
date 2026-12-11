import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

import puppeteer from 'puppeteer-core';
import type { Page } from 'puppeteer-core';

import { findChrome } from './find-chrome.ts';
import { buildLearningSite } from './build-learning-pages.ts';
import { translatedPagePaths } from './bilingual-routes.ts';
import { examplePagePath } from './example-pages.ts';
import { EXAMPLE_MARKDOWN, PUBLIC_GUIDE_BINARY_ASSETS } from './guide-content.ts';
import { pageOutputPaths } from './pages-route-manifest.ts';
import { truncateContext } from '../docs/pages/sdlc-development/guides/renderer/copy-buttons.ts';
import { findTranslation } from './i18n/core.ts';

const siteRoot = process.cwd();
const translatableAttributes = [
  'alt',
  'aria-description',
  'aria-label',
  'content',
  'data-label',
  'placeholder',
  'title',
  'value',
];
const contentType = (filename: string): string => {
  const extension = extname(filename);
  return (
    {
      '.css': 'text/css',
      '.html': 'text/html',
      '.ico': 'image/x-icon',
      '.js': 'text/javascript',
      '.json': 'application/json',
      '.md': 'text/markdown',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
    }[extension] ?? 'application/octet-stream'
  );
};

const serveFile = async (
  output: string,
  pathname: string,
  response: import('node:http').ServerResponse,
): Promise<void> => {
  const requested = resolve(output, '.' + decodeURIComponent(pathname));
  if (requested !== output && !requested.startsWith(output + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const content = await readFile(requested);
    response.writeHead(200, { 'content-type': contentType(requested) });
    response.end(content);
  } catch {
    response.writeHead(404).end();
  }
};

const sourcePublicPages = [
  ...pageOutputPaths,
  ...EXAMPLE_MARKDOWN.map((path) => `guides/${examplePagePath(path)}`),
  ...PUBLIC_GUIDE_BINARY_ASSETS.filter((path) =>
    path.endsWith('examples/legacy-calculator/confluence-page.html'),
  ).map((path) => `guides/${path}`),
];
const publicOrigin = 'https://apolenkov.github.io';
const projectBase = '/ai-pdlc-learning-site/';
const pageHref = (locale: 'en' | 'ru', route: string): string =>
  route === 'index.html' && locale === 'en'
    ? `${publicOrigin}${projectBase}`
    : `${publicOrigin}${projectBase}${locale}/${route === 'index.html' ? '' : route}`;

const openStablePage = async (page: Page, url: string): Promise<void> => {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForNetworkIdle({ idleTime: 100, timeout: 5_000 });
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
};

const missingLiteralTokens = async (page: Page, tokens: string[]): Promise<string[]> =>
  page.evaluate(
    (expected) =>
      expected.filter((token) => !document.documentElement.textContent?.includes(token)),
    tokens,
  );

const literalTokensForRoute = (route: string, locale: 'en' | 'ru'): string[] =>
  route === 'guides/p2-git.html'
    ? [
        'intent-1.md',
        'с-git',
        'без-git',
        'черновик.txt',
        'другая-граница',
        'TOKEN=пример',
        'граница-б',
        'граница-в',
        'получено',
      ]
    : route === 'guides/s4b-legacy.html'
      ? [locale === 'en' ? 'FR-2' : 'ФТ-2']
      : [];

type CoverageScan = Readonly<{
  text: string[];
  attributes: string[];
  missingLiteralTokens: string[];
  terminalCopyLabels: Array<{ aria: string; firstLine: string }>;
}>;

const scanEnglishPage = async (page: Page, literalTokens: string[]): Promise<CoverageScan> =>
  page.evaluate(
    ({ attributeNames, tokens }) => {
      const withoutKnownLiterals = (value: string): string => {
        let result = value;
        for (const token of tokens) result = result.replaceAll(token, '');
        return result;
      };
      const text: string[] = [];
      const hasUntranslated = (value: string): boolean =>
        /[\u0400-\u04ff]/u.test(withoutKnownLiterals(value));
      if (hasUntranslated(document.title)) text.push('document.title=' + document.title);
      const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (
          parent &&
          !parent.closest('code,pre,script,style,textarea,a[lang="ru"]') &&
          hasUntranslated(node.textContent ?? '')
        )
          text.push((node.textContent ?? '').trim());
      }
      const attributes: string[] = [];
      const terminalCopyLabels: Array<{ aria: string; firstLine: string }> = [];
      const terminalCopyLabel = (
        element: Element,
        name: string,
        value: string | null,
      ): { aria: string; firstLine: string } | undefined => {
        if (
          name !== 'aria-label' ||
          !element.matches('button.copy-example') ||
          element.closest('.terminal-copy') === null ||
          !value?.startsWith('Copy: ')
        )
          return undefined;
        const code = element.closest('.terminal-copy')?.querySelector('pre code')?.textContent;
        const firstLine = code
          ?.split('\n')
          .map((line) => line.trim())
          .find((line) => line.length > 0)
          ?.replace(/^\$\s*/u, '')
          .trim();
        return firstLine ? { aria: value, firstLine } : undefined;
      };
      for (const element of document.documentElement.querySelectorAll('*')) {
        if (element.closest('code,pre,script,style,textarea')) continue;
        for (const name of attributeNames) {
          const value = element.getAttribute(name);
          const copyLabel = terminalCopyLabel(element, name, value);
          if (copyLabel) terminalCopyLabels.push(copyLabel);
          else if (value && hasUntranslated(value)) attributes.push(name + '=' + value);
        }
      }
      const missingLiteralTokens = tokens.filter(
        (token) => !document.documentElement.textContent?.includes(token),
      );
      return { text, attributes, missingLiteralTokens, terminalCopyLabels };
    },
    { attributeNames: translatableAttributes, tokens: literalTokens },
  );

const checkLocaleRoute = async (
  output: string,
  route: string,
  locale: 'en' | 'ru',
): Promise<string[]> => {
  const outputPath = locale === 'en' && route === 'index.html' ? route : `${locale}/${route}`;
  const html = await readFile(join(output, outputPath), 'utf8');
  const pageBase = `${publicOrigin}${projectBase}${locale === 'en' && route === 'index.html' ? '' : `${locale}/${route}`}`;
  const failures: string[] = [];
  if (!new RegExp(`<html\\b[^>]*\\blang="${locale}"`, 'u').test(html))
    failures.push(`${outputPath}: wrong document language`);
  if (/<meta\s+http-equiv="refresh"/iu.test(html))
    failures.push(`${outputPath}: a public content route is only a redirect`);
  if (!/<main\b/iu.test(html)) failures.push(`${outputPath}: no main content`);

  for (const alternate of ['en', 'ru'] as const) {
    const expectedAlternate = pageHref(alternate, route);
    const alternateHref = new RegExp(
      `<link rel="alternate" hreflang="${alternate}" href="([^"]+)"`,
      'u',
    ).exec(html)?.[1];
    if (alternateHref !== expectedAlternate)
      failures.push(
        `${outputPath}: hreflang ${alternate} points to ${alternateHref ?? '(missing)'}`,
      );

    const menuHref = new RegExp(`<a href="([^"]+)" lang="${alternate}"`, 'u').exec(html)?.[1];
    if (!menuHref) {
      failures.push(`${outputPath}: missing ${alternate} language-menu link`);
      continue;
    }
    const expectedPath =
      route === 'index.html' ? `${projectBase}${alternate}` : new URL(expectedAlternate).pathname;
    const actualUrl = new URL(menuHref, pageBase);
    if (
      actualUrl.origin !== publicOrigin ||
      actualUrl.pathname.replace(/\/$/u, '') !== expectedPath.replace(/\/$/u, '')
    )
      failures.push(`${outputPath}: language-menu ${alternate} points to ${actualUrl.href}`);
  }

  if (
    !/<details class="language-switch"><summary>(?:Language|Язык)<\/summary><div role="group" aria-label=/u.test(
      html,
    )
  )
    failures.push(
      `${outputPath}: language menu is missing its native keyboard control or group label`,
    );
  const currentMenuLink = new RegExp(`<a href="[^"]+" lang="${locale}" aria-current="page"`, 'u');
  if (!currentMenuLink.test(html))
    failures.push(`${outputPath}: current locale is not marked in menu`);
  return failures;
};

await test('the active public-source inventory has paired real EN and RU content for all 43 pages', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'bilingual-source-inventory-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);

  assert.equal(
    EXAMPLE_MARKDOWN.length,
    11,
    'all generated Markdown examples belong to the inventory',
  );
  assert.equal(
    sourcePublicPages.filter((path) => path.endsWith('legacy-calculator/confluence-page.html'))
      .length,
    1,
    'the legacy Confluence example belongs to the inventory',
  );
  assert.equal(sourcePublicPages.length, 43);
  assert.equal(new Set(sourcePublicPages).size, 43, 'the inventory has no duplicate source routes');

  const failures: string[] = [];
  for (const route of sourcePublicPages) {
    for (const locale of ['en', 'ru'] as const)
      failures.push(...(await checkLocaleRoute(output, route, locale)));
  }
  assert.deepEqual(failures, [], JSON.stringify(failures.slice(0, 80), null, 2));
});

await test('every English-translated route renders without untranslated Russian UI or prose', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'bilingual-content-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);

  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    void serveFile(output, pathname, response).catch(() => response.writeHead(500).end());
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = 'http://127.0.0.1:' + address.port;
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    headless: true,
    args: process.env.CI === 'true' ? ['--no-sandbox'] : [],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith(origin)) void request.continue().catch(() => undefined);
    else void request.abort().catch(() => undefined);
  });
  const failures: Array<{ route: string; text: string[]; attributes: string[] }> = [];
  const routes = translatedPagePaths(siteRoot);
  assert.equal(
    routes.length,
    43,
    'the coverage set includes all 43 English DOM routes, including examples',
  );

  for (const route of routes) {
    await openStablePage(page, origin + '/en/' + route);
    const englishLiteralTokens = literalTokensForRoute(route, 'en');
    const result = await scanEnglishPage(page, englishLiteralTokens);
    const dictionary = await page.evaluate(() => window.courseEnglishDictionary ?? {});
    for (const { aria, firstLine } of result.terminalCopyLabels) {
      const context = truncateContext(firstLine);
      const fullLabel = findTranslation(`Скопировать: ${context}`, dictionary);
      const translatedContext = findTranslation(context, dictionary);
      const expected = fullLabel ?? `Copy: ${translatedContext ?? context}`;
      if (aria !== expected) result.attributes.push(`aria-label=${aria}; expected=${expected}`);
    }
    const missingRussianLiteralTokens: string[] = [];
    const russianLiteralTokens = literalTokensForRoute(route, 'ru');
    if (russianLiteralTokens.length) {
      await openStablePage(page, origin + '/ru/' + route);
      missingRussianLiteralTokens.push(...(await missingLiteralTokens(page, russianLiteralTokens)));
    }
    if (
      result.text.length ||
      result.attributes.length ||
      result.missingLiteralTokens.length ||
      missingRussianLiteralTokens.length
    )
      failures.push({
        route,
        text: [
          ...result.text.slice(0, 12),
          ...result.missingLiteralTokens.map((token) => `missing EN literal ${token}`),
          ...missingRussianLiteralTokens.map((token) => `missing RU literal ${token}`),
        ],
        attributes: result.attributes.slice(0, 12),
      });
  }

  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
});
