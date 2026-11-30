import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';

// agent-size-guard stops a commit that grows a file over 20 000 bytes (TASK-916). Guide step texts
// are written by hand, so a stage that outgrows the limit gets one more step module instead.
const LIMIT = 20_000;
const CONTENT_DIR = resolve(import.meta.dirname, '../docs/pages/sdlc-development/guides/content');

const oversized = (sizes: readonly (readonly [string, number])[]): string[] =>
  sizes.filter(([, size]) => size > LIMIT).map(([name, size]) => `${name}: ${size} bytes`);

await test('every guide content module stays within the 20 000-byte size limit', async () => {
  const names = (await readdir(CONTENT_DIR)).filter((name) => name.endsWith('.ts')).sort();
  assert.ok(names.length >= 30, `expected the guide content sources, found ${names.length}`);
  const sizes = await Promise.all(
    names.map(async (name) => [name, (await stat(resolve(CONTENT_DIR, name))).size] as const),
  );
  assert.deepEqual(oversized(sizes), []);
});

await test('the size check reports a module over the limit (negative control)', () => {
  assert.deepEqual(
    oversized([
      ['big.ts', LIMIT + 1],
      ['edge.ts', LIMIT],
    ]),
    ['big.ts: 20001 bytes'],
  );
});
