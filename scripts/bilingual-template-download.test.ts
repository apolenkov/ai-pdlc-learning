import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

import { buildLearningSite } from './build-learning-pages.ts';
import { compareLiteralNodes, extractMarkdownLiteralRuns } from './bilingual-literals.ts';
import { siteMarkdownLinks } from './markdown-links.ts';
import { lintIntent } from '../standards/sdlc-analysis-standard/tools/intent-lint.ts';

const guideRoot = resolve(process.cwd(), 'docs/pages/sdlc-development/guides');
const sortedMarkdownParts = async (directory: string): Promise<string[]> =>
  (await readdir(resolve(guideRoot, directory)))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => resolve(guideRoot, directory, name));
const metarepositoryTemplateLiterals = (value: string): { tokens: string[]; product: string } => {
  const tokens = [
    ...value.matchAll(
      /(?<![A-Za-z0-9])(?:EXP-001|product-specs|web|api|main|SHA|MR)(?![A-Za-z0-9])/gu,
    ),
  ].map((match) => match[0]);
  const product = /^(?:Product|Продукт): ([^\n]+)$/mu.exec(value)?.[1] ?? '';
  return { tokens, product };
};

await test('the authored analysis template translates its downloadable pre while preserving its literals', async () => {
  const templatePath = 'examples/credit-calculator-intents/intent-template';
  const [russian, english] = await Promise.all([
    readFile(resolve(guideRoot, templatePath + '.md'), 'utf8'),
    readFile(resolve(guideRoot, templatePath + '.en.md'), 'utf8'),
  ]);
  const russianPre = extractMarkdownLiteralRuns(russian).filter((node) => node.tag === 'pre');
  const englishPre = extractMarkdownLiteralRuns(english).filter((node) => node.tag === 'pre');
  assert.equal(russianPre.length, 1);
  assert.equal(englishPre.length, 1);
  assert.notEqual(englishPre[0]?.text, russianPre[0]?.text);
  assert.doesNotMatch(englishPre[0]?.text ?? '', /[\u0400-\u04ff]/u);
  for (const heading of [
    '# Intent:',
    'Initiator:',
    'Decision owner:',
    'Status: draft',
    'Source:',
    '## Problem',
    '## Outcome',
    '## Boundaries',
    '## Success Measures',
    '## Open Questions',
  ])
    assert.ok(englishPre[0]?.text.includes(heading), `translated analysis template has ${heading}`);
  assert.deepEqual(
    compareLiteralNodes(
      englishPre.map((node) => ({ ...node, marker: 'template' })),
      russianPre.map((node) => ({ ...node, marker: 'template' })),
      { allowedPreText: new Map([[0, 'template']]) },
    ),
    [],
    'the translated prompt is allowed, while its embedded code/path literals stay exact',
  );
});

await test('built English downloads serve translated analysis and metarepository templates', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'bilingual-template-download-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);
  const downloaded = await readFile(
    join(output, 'en/guides/examples/credit-calculator-intents/intent-template.md'),
    'utf8',
  );
  const authored = await readFile(
    resolve(guideRoot, 'examples/credit-calculator-intents/intent-template.en.md'),
    'utf8',
  );
  assert.equal(
    downloaded,
    siteMarkdownLinks(authored),
    'the download is the authored file with the site links',
  );
  const template = extractMarkdownLiteralRuns(downloaded).find((node) => node.tag === 'pre');
  assert.ok(template);
  assert.match(template.text, /## Boundaries/u);
  assert.doesNotMatch(template.text, /[\u0400-\u04ff]/u);

  const metarepositoryDownload = await readFile(
    join(output, 'en/guides/metarepository.md'),
    'utf8',
  );
  const expectedMetarepository = [
    readFile(resolve(guideRoot, 'metarepository.en.md'), 'utf8'),
    ...(await sortedMarkdownParts('metarepository-en')).map((path) => readFile(path, 'utf8')),
  ];
  assert.equal(metarepositoryDownload, (await Promise.all(expectedMetarepository)).join(''));
  const metarepositoryTemplate = extractMarkdownLiteralRuns(metarepositoryDownload).find(
    (node) => node.tag === 'pre' && node.text.includes('# EXP-001:'),
  );
  assert.ok(metarepositoryTemplate);
  assert.match(metarepositoryTemplate.text, /# EXP-001: <observable outcome>/u);
  assert.doesNotMatch(metarepositoryTemplate.text, /[\u0400-\u04ff]/u);
});

await test('the metarepository task-contract template translates only its numbered learner prompt', async () => {
  const [russian, english] = await Promise.all([
    readFile(resolve(guideRoot, 'metarepository/01-steps.md'), 'utf8'),
    readFile(resolve(guideRoot, 'metarepository-en/01-steps.md'), 'utf8'),
  ]);
  const russianPre = extractMarkdownLiteralRuns(russian).filter((node) => node.tag === 'pre');
  const englishPre = extractMarkdownLiteralRuns(english).filter((node) => node.tag === 'pre');
  assert.equal(russianPre.length, 7);
  assert.equal(englishPre.length, 7);
  const russianTemplate = [russianPre[6]!];
  const englishTemplate = [englishPre[6]!];
  assert.notEqual(englishTemplate[0]!.text, russianTemplate[0]!.text);
  assert.doesNotMatch(englishTemplate[0]!.text, /[\u0400-\u04ff]/u);
  assert.match(englishTemplate[0]!.text, /# EXP-001: <observable outcome>/u);
  for (const field of [
    'Product:',
    'Source request:',
    'Outcome owner and reviewer:',
    'Requirements Store:',
    'Metarepository context:',
    'Code repository web and starting SHA:',
    'Code repository api and starting SHA:',
    'Working branch and directory:',
    'Allowed:',
    'Acceptance:',
    'Limits and stop conditions:',
    'Outcome:',
    'Release:',
  ])
    assert.ok(englishTemplate[0]!.text.includes(field), `task-contract template has ${field}`);
  assert.deepEqual(
    metarepositoryTemplateLiterals(englishTemplate[0]!.text),
    metarepositoryTemplateLiterals(russianTemplate[0]!.text),
    'EXP-001, product a, Store, repositories, branch, SHA and MR names stay exact',
  );
  assert.deepEqual(
    compareLiteralNodes(
      englishTemplate.map((node) => ({ ...node, marker: 'template' })),
      russianTemplate.map((node) => ({ ...node, marker: 'template' })),
      { allowedPreText: new Map([[0, 'template']]) },
    ),
    [],
  );
});

await test('a filled English analysis template passes intent-lint in analysis mode', async () => {
  const authored = await readFile(
    resolve(guideRoot, 'examples/credit-calculator-intents/intent-template.en.md'),
    'utf8',
  );
  const template = extractMarkdownLiteralRuns(authored).find((node) => node.tag === 'pre');
  assert.ok(template);
  const body = /^\s*`{3,}[^\n]*\n([\s\S]*?)\n`{3,}\s*$/u.exec(template.text)?.[1] ?? template.text;
  const filled = body.replace(/<[^>\n]+>/gu, 'Filled by the learner');
  assert.doesNotMatch(filled, /</u);
  assert.deepEqual(lintIntent(filled, 'analysis'), []);
});
