import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';

// stryker.guard.config.json mutates the whole build-learning-pages.ts. Comments in the file switch
// mutation off ("Stryker disable all") and back on ("Stryker restore all"), so the region moves
// with the code instead of a line range that a line added above it would silently shift.
const ROOT = resolve(import.meta.dirname, '..');
const GUARD_FILE = 'scripts/build-learning-pages.ts';
const GUARDED = [
  // The CSP rewrite of allowNavigationHandlers; its hash list stays outside, as before.
  "script-src-attr 'unsafe-hashes'",
  'export const bundleMotion',
  'const physicalPath',
  'const assertNoOutputSymlinks',
  'export const assertSafeOutputDir',
];

/** The source between the one "Stryker restore all" and the next "Stryker disable all". */
const mutatedRegion = (source: string): string => {
  const restores = source.split('// Stryker restore all').length - 1;
  assert.equal(restores, 1, 'exactly one region is restored for mutation');
  const start = source.indexOf('// Stryker restore all');
  const disable = source.lastIndexOf('// Stryker disable all', start);
  assert.ok(disable >= 0, 'mutation is off before the region');
  const end = source.indexOf('// Stryker disable all', start);
  assert.ok(end > start, 'mutation is off again after the region');
  return source.slice(start, end);
};

await test('mutation:guard mutates the whole file and its region holds the guarded code', async () => {
  const config: unknown = JSON.parse(
    await readFile(resolve(ROOT, 'stryker.guard.config.json'), 'utf8'),
  );
  assert.ok(
    config && typeof config === 'object' && 'mutate' in config && Array.isArray(config.mutate),
  );
  assert.deepEqual(config.mutate, [GUARD_FILE]);
  const region = mutatedRegion(await readFile(resolve(ROOT, GUARD_FILE), 'utf8'));
  for (const name of GUARDED) assert.ok(region.includes(name), `${name} is mutated`);
});

await test('a guarded function outside the region is reported (negative control)', () => {
  const source = [
    '// Stryker disable all',
    '// Stryker restore all',
    'const physicalPath = 1;',
    '// Stryker disable all',
    'export const assertSafeOutputDir = 2;',
  ].join('\n');
  const region = mutatedRegion(source);
  assert.ok(region.includes('const physicalPath'));
  assert.ok(!region.includes('export const assertSafeOutputDir'));
  assert.throws(() => mutatedRegion('// Stryker restore all\nconst a = 1;'));
});
