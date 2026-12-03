import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintIntent } from '../tools/intent-lint.ts';

const standardRoot = fileURLToPath(new URL('../', import.meta.url));
const repositoryRoot = join(standardRoot, '../..');
const examples = join(repositoryRoot, 'docs/pages/sdlc-development/guides/examples/intent-plan');
const read = (name: string): Promise<string> => readFile(join(examples, name), 'utf8');

await test('strong English Intent passes both supported modes', async () => {
  const markdown = await read('strong-intent.en.md');
  assert.deepEqual(lintIntent(markdown, 'stage1'), []);
  assert.deepEqual(lintIntent(markdown, 'analysis'), []);
});

await test('complete but semantically weak English Intent passes structural lint', async () => {
  assert.deepEqual(lintIntent(await read('weak-complete-intent.en.md'), 'stage1'), []);
});

await test('weak English Intent reports the missing measurement and plan structure', async () => {
  const markdown = await read('weak-intent.en.md');
  assert.deepEqual(lintIntent(markdown, 'analysis'), []);
  const violations = lintIntent(markdown, 'stage1');
  const rules = new Set(violations.map(({ rule }) => rule));
  assert.ok(rules.has('measurement-field'));
  assert.ok(rules.has('plan-table'));
  assert.ok(rules.has('empty-section'));
  assert.ok(!rules.has('mixed-language'));
});

await test('a document with English and Russian template markers is rejected as mixed', async () => {
  const markdown = (await read('strong-intent.en.md'))
    .replace('Initiator:', 'Инициатор:')
    .replace('## Problem', '## Проблема');
  assert.deepEqual(lintIntent(markdown, 'stage1'), [
    { rule: 'mixed-language', message: 'Intent template mixes language markers.' },
  ]);
});

await test('a Russian field name inside English header content is not a language marker', async () => {
  const markdown = (await read('strong-intent.en.md')).replace(
    'Source: Credit department request and initiator’s answers',
    'Source: legacy note uses the Russian label Инициатор: from another document',
  );
  assert.deepEqual(lintIntent(markdown, 'stage1'), []);
});

await test('Russian plan placeholder diagnostic keeps its existing wording', async () => {
  const markdown = (await read('strong-intent.md')).replace('| change-3 |', '| change-3 | <what>');
  assert.deepEqual(
    lintIntent(markdown, 'stage1').filter(({ rule }) => rule === 'placeholder'),
    [{ rule: 'placeholder', message: 'Строка «change-3» содержит заглушку <…>.' }],
  );
});

await test('intent-lint CLI handles English files by path in both modes', () => {
  const run = (file: string, mode?: 'analysis' | 'stage1') =>
    spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        join(standardRoot, 'tools/intent-lint.ts'),
        join(examples, file),
        ...(mode ? ['--mode', mode] : []),
      ],
      { cwd: standardRoot, encoding: 'utf8' },
    );
  const strong = run('strong-intent.en.md');
  assert.equal(strong.status, 0);
  assert.equal(strong.stdout, 'intent lint passed (mode stage1)\n');
  assert.equal(run('strong-intent.en.md', 'analysis').status, 0);
  const weak = run('weak-intent.en.md');
  assert.equal(weak.status, 1);
  assert.match(weak.stderr, /\[measurement-field\] "Success Measures" is missing field "Metric"/u);
  assert.match(weak.stderr, /intent lint: \d+ violations \(mode stage1\)/u);
});
