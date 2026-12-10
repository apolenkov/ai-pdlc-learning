import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const GUARD = join(process.cwd(), 'scripts', 'corp-guard.ts');

const guardRepo = async (t: test.TestContext, rules: string) => {
  const root = await mkdtemp(join(tmpdir(), 'corp-guard-regex-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const work = join(root, 'work');
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
  );
  const stoplistPath = join(root, 'stoplist.tsv');
  Object.assign(env, {
    GIT_AUTHOR_NAME: 'Synthetic User',
    GIT_AUTHOR_EMAIL: 'synthetic@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic User',
    GIT_COMMITTER_EMAIL: 'synthetic@example.invalid',
    CORP_GUARD_STOPLIST: stoplistPath,
  });
  await writeFile(stoplistPath, rules);
  assert.equal(spawnSync('git', ['init', '-q', '-b', 'main', work], { env }).status, 0);
  const guard = (extraEnv: NodeJS.ProcessEnv = {}) =>
    spawnSync(process.execPath, ['--experimental-strip-types', GUARD, 'pre-commit'], {
      cwd: work,
      env: { ...env, ...extraEnv },
      encoding: 'utf8',
    });
  const stage = async (text: string) => {
    await writeFile(join(work, 'notes.md'), text);
    assert.equal(spawnSync('git', ['add', 'notes.md'], { cwd: work, env }).status, 0);
  };
  return { guard, stage };
};

await test('unsupported Python regex syntax fails closed without echoing the rule', async (t) => {
  const { guard } = await guardRepo(t, 'name\t(?P<1>Zorbex)\n');
  const result = guard();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /invalid Python regex; refusing to pass/u);
  assert.doesNotMatch(result.stderr, /Zorbex/u);
});

await test('stop-list word boundaries use Python Unicode semantics', async (t) => {
  const repo = await guardRepo(t, 'CS:word\t\\bCafé\\b\n');
  await repo.stage('prefix Café suffix\n');
  const result = repo.guard();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /^ {2}word: /mu);
  assert.doesNotMatch(result.stderr, /Café/u);
});

await test('Python regex adapter keeps UTF-8 matching under a Latin-1 stdio environment', async (t) => {
  const repo = await guardRepo(t, 'word\tёж\n');
  await repo.stage('A ЁЖ is written in Cyrillic.\n');
  const result = repo.guard({ PYTHONIOENCODING: 'latin-1' });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /^ {2}word: /mu);
});

await test('stop-list escaped punctuation keeps Python stdlib regex semantics', async (t) => {
  const repo = await guardRepo(
    t,
    'CS:name\t\\bIvan\\ Petrov\\b|acme\\-corp|foo\\@bar|x\\#y|under\\_score\n',
  );
  await repo.stage('Ivan Petrov; acme-corp; foo@bar; x#y; under_score\n');
  const result = repo.guard();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /^ {2}name: /mu);
  assert.doesNotMatch(result.stderr, /Ivan Petrov|acme-corp|foo@bar|x#y|under_score/u);
});
