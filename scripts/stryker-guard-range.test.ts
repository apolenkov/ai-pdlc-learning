import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';

// stryker.guard.config.json mutates a fixed line range of build-learning-pages.ts. A line added above
// the range shifts it silently, so mutation:guard stops checking the code it was chosen for (TASK-916).
const ROOT = resolve(import.meta.dirname, '..');
const GUARD_FILE = 'scripts/build-learning-pages.ts';
// The range starts after the CSP hash list of allowNavigationHandlers and ends on the lstat guard of
// assertNoOutputSymlinks. Move both edges together when that code changes.
const FIRST = "    .join(' ');";
const LAST =
  '      // Stryker disable BlockStatement,ConditionalExpression: a non-ENOENT failure resurfaces in physicalPath';

const rangeEdges = (mutate: readonly string[], source: string): [string, string] => {
  const entry = mutate.find((item) => item.startsWith(`${GUARD_FILE}:`));
  assert.ok(entry, `the guard mutates a line range of ${GUARD_FILE}`);
  const range = /:(\d+)-(\d+)$/u.exec(entry);
  assert.ok(range, `expected a line range in ${entry}`);
  const lines = source.split('\n');
  return [lines[Number(range[1]) - 1] ?? '', lines[Number(range[2]) - 1] ?? ''];
};

await test('the guard mutation range still starts and ends on the code it was chosen for', async () => {
  const config: unknown = JSON.parse(
    await readFile(resolve(ROOT, 'stryker.guard.config.json'), 'utf8'),
  );
  assert.ok(
    config && typeof config === 'object' && 'mutate' in config && Array.isArray(config.mutate),
  );
  const source = await readFile(resolve(ROOT, GUARD_FILE), 'utf8');
  assert.deepEqual(rangeEdges(config.mutate.map(String), source), [FIRST, LAST]);
});

await test('a shifted guard range is reported (negative control)', () => {
  const source = ['before', FIRST, 'inside', LAST, 'after'].join('\n');
  assert.deepEqual(rangeEdges([`${GUARD_FILE}:2-4`], source), [FIRST, LAST]);
  assert.notDeepEqual(rangeEdges([`${GUARD_FILE}:1-3`], source), [FIRST, LAST]);
});
