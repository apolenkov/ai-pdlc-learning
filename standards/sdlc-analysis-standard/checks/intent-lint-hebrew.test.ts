import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintIntent } from '../tools/intent-lint.ts';

const checkRoot = fileURLToPath(new URL('.', import.meta.url));
const fixtures = join(checkRoot, 'fixtures/he');
const read = (name: string): Promise<string> => readFile(join(fixtures, name), 'utf8');
const withRule =
  (rule: string) =>
  (violation: { rule: string }): boolean =>
    violation.rule === rule;

await test('a complete Hebrew strong-intent fixture passes strict stage1', async () => {
  assert.deepEqual(lintIntent(await read('strong-intent.md'), 'stage1'), []);
});

await test('a structurally complete but semantically weak Hebrew intent passes stage1', async () => {
  // The linter checks structure. A reviewer must reject the solution-as-problem example.
  assert.deepEqual(lintIntent(await read('weak-complete-intent.md'), 'stage1'), []);
});

await test('the Hebrew template labels are recognized and its placeholders are rejected', async () => {
  const templatePath = join(
    checkRoot,
    '../../../docs/pages/sdlc-development/guides/examples/intent-plan/intent-template.he.md',
  );
  const violations = lintIntent(await readFile(templatePath, 'utf8'), 'stage1');
  assert.ok(violations.some(withRule('placeholder')));
  assert.equal(violations.some(withRule('header-field')), false);
  assert.equal(violations.some(withRule('empty-section')), false);
  assert.equal(violations.some(withRule('measurement-field')), false);
});

await test('a missing Hebrew measurement field fails stage1 with a Hebrew diagnostic', async () => {
  const strong = await read('strong-intent.md');
  const missingDate = strong.replace(/^- תאריך בדיקה:.*\n/mu, '');
  const violation = lintIntent(missingDate, 'stage1').find(withRule('measurement-field'));
  assert.ok(violation);
  assert.match(violation.message, /סימני הצלחה/u);
  assert.match(violation.message, /תאריך בדיקה/u);
});

await test('an undefined Hebrew baseline requires a reason', async () => {
  const weak = await read('weak-complete-intent.md');
  const noReason = weak.replace('ערך בסיס: לא נקבע — לא נאספו מדידות', 'ערך בסיס: לא נקבע');
  assert.ok(lintIntent(noReason, 'stage1').some(withRule('undefined-without-reason')));
});

await test('Hebrew change IDs remain unique ASCII change-N identifiers', async () => {
  const strong = await read('strong-intent.md');
  const duplicate = strong.replace('change-2', 'change-1');
  assert.ok(lintIntent(duplicate, 'stage1').some(withRule('duplicate-change-id')));
});

await test('a mixed Hebrew and English intent is rejected', async () => {
  const strong = await read('strong-intent.md');
  assert.ok(
    lintIntent(strong.replace('## בעיה', '## Problem'), 'stage1').some(withRule('mixed-language')),
  );
});

await test('an intentionally incomplete Hebrew weak intent fails the expected stage1 rules', async () => {
  const violations = lintIntent(await read('weak-intent.md'), 'stage1');
  assert.ok(violations.some(withRule('measurement-field')));
  assert.ok(violations.some(withRule('plan-table')));
  assert.ok(violations.some(withRule('empty-section')));
  assert.ok(violations.every(({ message }) => !/отсутствует|без поля|пустой/u.test(message)));
});

await test('foreign field names inside ordinary Hebrew prose and values do not mark the template mixed', async () => {
  const strong = await read('strong-intent.md');
  const prose = strong.replace(
    '## בעיה\n',
    '## בעיה\n\nבדיון הופיעו שמות השדות Problem, Outcome, Status, «Проблема» ו«Состояние» בתוך משפט רגיל.\n',
  );
  const value = prose.replace(
    'מקור: פניית מחלקת האשראי ותשובות היוזם',
    'מקור: במסמך המקור מופיעים גם השמות Problem, Status, «Проблема» ו«Состояние»',
  );
  assert.equal(lintIntent(value, 'stage1').some(withRule('mixed-language')), false);
});

await test('the short Hebrew analysis template uses the same literal state field and no mixed-language error', async () => {
  const templatePath = join(
    checkRoot,
    '../../../docs/pages/sdlc-development/guides/examples/credit-calculator-intents/intent-template.he.md',
  );
  const violations = lintIntent(await readFile(templatePath, 'utf8'), 'analysis');
  assert.equal(violations.some(withRule('mixed-language')), false);
  assert.equal(violations.some(withRule('header-field')), false);
});
