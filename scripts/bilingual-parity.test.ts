import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { checkTranslationPair, scanTranslationCatalog } from './bilingual-parity-support.ts';

const isTranslationCatalog = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((translation: unknown) => typeof translation === 'string');

const catalogDirectory = resolve(import.meta.dirname, 'i18n/catalogs');

await test('all page catalog source-to-English pairs preserve Latin terms, identifiers, code, and numeric values', () => {
  const findings = readdirSync(catalogDirectory)
    .filter((filename) => filename.endsWith('.json'))
    .sort()
    .flatMap((filename) => {
      const entries: unknown = JSON.parse(
        readFileSync(resolve(catalogDirectory, filename), 'utf8'),
      );
      assert.ok(isTranslationCatalog(entries), filename);
      return scanTranslationCatalog(filename, entries);
    });

  assert.deepEqual(findings, [], JSON.stringify(findings, null, 2));
});

await test('English technical names, paths, and commands retain their source spelling', () => {
  const sourceTeam = 'Команда AI PDLC Process Development Team отвечает за процесс.';
  assert.ok(
    checkTranslationPair('fixture', sourceTeam, 'AI PDLC Process Development Team').length === 0,
  );
  assert.ok(
    checkTranslationPair('fixture', sourceTeam, 'Команда AI PDLC Team отвечает за процесс.').some(
      (issue) => issue.reason === 'technical-term',
    ),
  );
  assert.deepEqual(
    checkTranslationPair(
      'fixture',
      'Комплект:\n    Git Bash\n    Node.js',
      'Package:\n    Git Bash\n    Node.js',
    ),
    [],
  );

  assert.ok(
    checkTranslationPair('fixture', 'Merge Request (MR)', 'Merge Request (MR)').length === 0,
  );
  assert.ok(
    checkTranslationPair('fixture', 'Merge Request (MR)', 'Pull Request (PR)').some(
      (issue) => issue.reason === 'technical-term',
    ),
  );

  const pathSource = 'Use VS Code and inspect openspec/changes/bilingual-course.';
  assert.ok(
    checkTranslationPair(
      'fixture',
      pathSource,
      'Use VS Code and inspect openspec/changes/bilingual-course.',
    ).length === 0,
  );
  const commaCorruption = checkTranslationPair(
    'fixture',
    pathSource,
    'Use VS, Code and inspect openspec/changes/, bilingual-course.',
  );
  assert.ok(commaCorruption.some((issue) => issue.reason === 'technical-term'));
  assert.ok(commaCorruption.some((issue) => issue.reason === 'internal-identifier'));
  assert.deepEqual(
    checkTranslationPair(
      'fixture',
      'Выберите Compare with Selected.',
      'Choose Compare with Selected.',
    ),
    [],
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'Выберите Compare with Selected.',
      'Choose Compare, with Selected.',
    ).some((issue) => issue.reason === 'technical-term'),
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'Сначала выберите Select for Compare.',
      'First choose Select for Compare.',
    ).length === 0,
  );

  const branchSource = 'Use branch feature/guide-en and edit docs/черновик.txt.';
  assert.ok(
    checkTranslationPair(
      'fixture',
      branchSource,
      'Use branch feature/guide-ru and edit docs/черновик.txt.',
    ).some((issue) => issue.reason === 'internal-identifier'),
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'Run `git switch -c feature/guide-en`.',
      'Run `git switch -c feature/guide-ru`.',
    ).some((issue) => issue.reason === 'code'),
  );
  assert.deepEqual(
    checkTranslationPair(
      'fixture',
      'На Mac нажмите Control+клик.',
      'On a Mac, press Control+click.',
    ),
    [],
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'На Mac нажмите Control+клик.',
      'On a Mac, press Control-click.',
    ).some((issue) => issue.reason === 'technical-term'),
  );
});

await test('numeric facts retain their sign, magnitude, and units', () => {
  assert.ok(checkTranslationPair('fixture', 'Снизить с 42 до 25.', 'Reduce from 25 to 42.').length);
  const signed = checkTranslationPair(
    'fixture',
    'Set the limit to -12.5%.',
    'Set the limit to 12.5%.',
  );
  assert.ok(signed.some((issue) => issue.reason === 'number' && issue.expected === '-12.5%'));
  assert.ok(signed.some((issue) => issue.reason === 'unexpected-number'));
  assert.ok(
    checkTranslationPair('fixture', 'Ставка 16%.', 'The rate is 16.').some(
      (issue) => issue.reason === 'number' && issue.expected === '16%',
    ),
  );
  const changedMagnitude = checkTranslationPair(
    'fixture',
    'Use 100 requests.',
    'Use 1,000 requests.',
  );
  assert.ok(changedMagnitude.some((issue) => issue.reason === 'number'));
  assert.ok(changedMagnitude.some((issue) => issue.reason === 'unexpected-number'));
  assert.ok(
    checkTranslationPair('fixture', 'Use version 2.', 'Use version 2 and add limit 9.').some(
      (issue) => issue.reason === 'unexpected-number',
    ),
  );
});

await test('public interface examples preserve source platform names even when they mention UI', () => {
  assert.deepEqual(
    checkTranslationPair(
      'fixture',
      'The public UI names GitLab and GitHub.',
      'The public UI names GitLab and GitHub.',
    ),
    [],
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'In the GitLab interface, choose the button.',
      'In the GitHub interface, choose the button.',
    ).some((issue) => issue.reason === 'technical-term'),
  );
  assert.deepEqual(
    checkTranslationPair('fixture', 'Установите nginx и kubectl.', 'Установите nginx и kubectl.'),
    [],
  );
  assert.ok(
    checkTranslationPair(
      'fixture',
      'Установите nginx и kubectl.',
      'Установите ng,inx и kubectl.',
    ).some((issue) => issue.reason === 'technical-term'),
  );
});
