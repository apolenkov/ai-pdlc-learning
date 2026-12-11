import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { basePathFor, DEFAULT_SITE_NAME, PUBLIC_BASE_PATH } from './bilingual-locales.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

await test('the Pages base path follows the repository name', () => {
  assert.equal(DEFAULT_SITE_NAME, 'ai-pdlc-learning-site');
  assert.equal(PUBLIC_BASE_PATH, basePathFor(process.env.PAGES_SITE_NAME ?? DEFAULT_SITE_NAME));
  assert.equal(basePathFor('ai-pdlc-learning'), '/ai-pdlc-learning/');
  assert.equal(basePathFor(' ai-pdlc-learning-site/ '), '/ai-pdlc-learning-site/');
  assert.throws(() => basePathFor('../ai-pdlc-learning'), /repository name/);
  assert.throws(() => basePathFor(''), /repository name/);
});

await test('a CI build takes PAGES_SITE_NAME from the repository name', () => {
  const env = { ...process.env, PAGES_SITE_NAME: 'ai-pdlc-learning' };
  const result = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--input-type=module',
      '--eval',
      "import { PUBLIC_BASE_PATH } from './scripts/bilingual-locales.ts'; process.stdout.write(PUBLIC_BASE_PATH);",
    ],
    { cwd: root, env, encoding: 'utf8' },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '/ai-pdlc-learning/');
});
