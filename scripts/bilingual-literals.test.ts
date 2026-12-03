import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

import puppeteer from 'puppeteer-core';

import { buildLearningSite } from './build-learning-pages.ts';
import { translatedPagePaths } from './bilingual-routes.ts';
import { findChrome } from './find-chrome.ts';
import { EXAMPLE_MARKDOWN } from './guide-content.ts';
import {
  compareLiteralNodes,
  extractMarkdownArtifactIdentifiers,
  extractMarkdownLiteralRuns,
  type LiteralMismatch,
  type LiteralNode,
} from './bilingual-literals.ts';

const guideRoot = resolve(process.cwd(), 'docs/pages/sdlc-development/guides');
const numericFacts = (value: string): { dates: string[]; digits: string[] } => {
  let remaining = value.replace(/(?<![\p{L}\p{N}_])на первом шаге(?![\p{L}\p{N}_])/giu, 'step 1');
  const dates: string[] = [];
  const datePatterns = [
    /(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/gu,
    /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/gu,
  ];
  for (const [index, pattern] of datePatterns.entries()) {
    remaining = remaining.replace(pattern, (...args: unknown[]) => {
      const day = String(index === 0 ? args[1] : args[3]).padStart(2, '0');
      const month = String(index === 0 ? args[2] : args[2]).padStart(2, '0');
      const year = String(index === 0 ? args[3] : args[1]);
      dates.push(`${year}-${month}-${day}`);
      return ' ';
    });
  }
  return {
    dates,
    digits: [...remaining.matchAll(/\d+/gu)].map((match) => match[0]),
  };
};
const contentType = (filename: string): string =>
  ({ '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' })[
    extname(filename)
  ] ?? 'application/octet-stream';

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

const sortedMarkdownParts = async (directory: string): Promise<string[]> =>
  (await readdir(resolve(guideRoot, directory)))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => resolve(guideRoot, directory, name));

await test('authored English Markdown preserves source code and artifact identifiers', async () => {
  const pairs = await Promise.all(
    EXAMPLE_MARKDOWN.map(async (sourcePath) => {
      const englishPath = sourcePath.replace(/\.md$/u, '.en.md');
      const [russian, english] = await Promise.all([
        readFile(resolve(guideRoot, sourcePath), 'utf8'),
        readFile(resolve(guideRoot, englishPath), 'utf8'),
      ]);
      return { sourcePath, russian, english };
    }),
  );

  const metarepositoryRussian = [
    readFile(resolve(guideRoot, 'metarepository.md'), 'utf8'),
    ...(await sortedMarkdownParts('metarepository')).map((path) => readFile(path, 'utf8')),
  ];
  const metarepositoryEnglish = [
    readFile(resolve(guideRoot, 'metarepository.en.md'), 'utf8'),
    ...(await sortedMarkdownParts('metarepository-en')).map((path) => readFile(path, 'utf8')),
  ];
  const [russianMeta, englishMeta] = await Promise.all([
    Promise.all(metarepositoryRussian),
    Promise.all(metarepositoryEnglish),
  ]);
  pairs.push({
    sourcePath: 'metarepository.md',
    russian: russianMeta.join(''),
    english: englishMeta.join(''),
  });

  for (const { sourcePath, russian, english } of pairs) {
    assert.deepEqual(
      numericFacts(english),
      numericFacts(russian),
      `${sourcePath}: numeric values must be preserved (date order and decimal separators may differ)`,
    );
    assert.deepEqual(
      extractMarkdownLiteralRuns(english),
      extractMarkdownLiteralRuns(russian),
      `${sourcePath}: fenced code, inline code, and HTML code must be byte-identical`,
    );
    assert.deepEqual(
      extractMarkdownArtifactIdentifiers(english).sort(),
      extractMarkdownArtifactIdentifiers(russian).sort(),
      `${sourcePath}: file, path, and branch names must remain unchanged in prose`,
    );
  }

  const [russianHtml, englishHtml] = await Promise.all([
    readFile(resolve(guideRoot, 'examples/legacy-calculator/confluence-page.html'), 'utf8'),
    readFile(resolve(guideRoot, 'examples/legacy-calculator/confluence-page.en.html'), 'utf8'),
  ]);
  assert.deepEqual(
    numericFacts(englishHtml.replace(/<[^>]*>/gu, ' ')),
    numericFacts(russianHtml.replace(/<[^>]*>/gu, ' ')),
    'confluence-page.en.html: numeric values must be preserved',
  );
});

await test('literal checks catch a changed branch or filename in prose', () => {
  const russian = 'Ветку `feat/1170-landing` и файл intent.md оставьте без изменений.';
  const changed = 'Ветку `feat, 1170-landing` и файл intent, md оставьте без изменений.';
  assert.notDeepEqual(
    extractMarkdownArtifactIdentifiers(changed).sort(),
    extractMarkdownArtifactIdentifiers(russian).sort(),
  );
});

await test('literal checks catch a changed number inside a code span', () => {
  const original = extractMarkdownLiteralRuns('Run `git log -n 24 --oneline`.');
  const changed = extractMarkdownLiteralRuns('Run `git log -n 42 --oneline`.');
  assert.notDeepEqual(compareLiteralNodes(original, changed), []);
});

await test('literal checks catch changed command output in a fenced block', () => {
  const original = extractMarkdownLiteralRuns('```text\nRows: 120\n```\n');
  const changed = extractMarkdownLiteralRuns('```text\nRows: 12\n```\n');
  assert.notDeepEqual(compareLiteralNodes(original, changed), []);
});

await test('numeric checks preserve the order of prose values', () => {
  assert.notDeepEqual(
    numericFacts('The input was 42 and the result was 25.'),
    numericFacts('The input was 25 and the result was 42.'),
  );
});

await test('the built DOM preserves code and pre text across all 43 EN/RU route pairs', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'bilingual-literal-dom-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);

  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    void serveFile(output, pathname, response).catch(() => {
      if (!response.headersSent) response.writeHead(500).end();
      else response.destroy();
    });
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

  const routes = translatedPagePaths(process.cwd());
  assert.equal(routes.length, 43);
  const failures: Array<{ route: string; mismatches: LiteralMismatch[] }> = [];
  for (const route of routes) {
    const localeNodes: LiteralNode[][] = [];
    for (const locale of ['en', 'ru'] as const) {
      const outputPath = locale === 'en' && route === 'index.html' ? route : `${locale}/${route}`;
      await page.goto(`${origin}/${outputPath}`, { waitUntil: 'domcontentloaded' });
      await page.waitForNetworkIdle({ idleTime: 100, timeout: 5_000 });
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      localeNodes.push(
        await page.$$eval('code,pre', (elements) =>
          elements.map((element) => {
            const tag: 'code' | 'pre' = element.tagName.toLowerCase() === 'code' ? 'code' : 'pre';
            return { tag, text: element.textContent ?? '' };
          }),
        ),
      );
    }
    const mismatches = compareLiteralNodes(localeNodes[0]!, localeNodes[1]!);
    if (mismatches.length) failures.push({ route, mismatches: mismatches.slice(0, 8) });
  }
  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
});
