import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const GUARD = join(process.cwd(), 'scripts', 'corp-guard.ts');
const HOST = 'secret.example.invalid';
const ZERO = '0'.repeat(40);

await test('pre-push checks matches across the 32-blob batch edge and redacts every ref', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'corp-guard-batch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const work = join(root, 'work');
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
  );
  Object.assign(env, {
    GIT_AUTHOR_NAME: 'Synthetic User',
    GIT_AUTHOR_EMAIL: 'synthetic@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic User',
    GIT_COMMITTER_EMAIL: 'synthetic@example.invalid',
    CORP_GUARD_STOPLIST: join(root, 'stoplist.tsv'),
  });
  const stoplistPath = join(root, 'stoplist.tsv');
  await writeFile(stoplistPath, 'host\tsecret[.]example[.]invalid\n');
  assert.equal(spawnSync('git', ['init', '-q', '-b', 'main', work], { env }).status, 0);
  const git = (...args: string[]): string => {
    const result = spawnSync('git', args, { cwd: work, env, encoding: 'utf8' });
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  const write = async (path: string, data: string): Promise<void> => {
    await mkdir(join(work, path, '..'), { recursive: true });
    await writeFile(join(work, path), data);
  };
  git('config', 'user.name', 'Synthetic User');
  git('config', 'user.email', 'synthetic@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', join(root, 'no-hooks'));

  await write('clean/seed.txt', 'synthetic base\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'synthetic base');
  git('checkout', '-b', 'batch-edge');
  for (let index = 0; index < 33; index++) {
    await write(`batch/item-${String(index).padStart(2, '0')}.txt`, `clean item ${index}\n`);
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'synthetic batch fixture');
  let sha = git('rev-parse', 'HEAD');
  const objectTypes = (commit: string): string[] => {
    const listed = git('rev-list', '--objects', '--no-object-names', commit).split('\n');
    const result = spawnSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype)'], {
      cwd: work,
      env,
      input: `${listed.join('\n')}\n`,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout
      .trim()
      .split('\n')
      .filter((line) => line.endsWith(' blob'))
      .map((line) => line.split(' ', 1)[0] ?? '');
  };
  const blobOrder = objectTypes(sha);
  assert.equal(blobOrder.length, 34);
  const paths = git('ls-tree', '-r', '--name-only', sha).split('\n');
  const pathForBlob = new Map(paths.map((path) => [git('rev-parse', `${sha}:${path}`), path]));
  const boundaryPaths = [blobOrder[31], blobOrder[32]].map((blob) => {
    const path = pathForBlob.get(blob ?? '');
    assert.ok(path, `missing path for blob ${blob}`);
    return path;
  });
  for (const [index, path] of boundaryPaths.entries()) {
    await write(path, `see https://${HOST}/batch-${index}\n`);
  }
  git('add', '-A');
  git('commit', '--amend', '-q', '--no-edit');
  sha = git('rev-parse', 'HEAD');
  const expectedBoundary = boundaryPaths.map((path) => git('rev-parse', `${sha}:${path}`));
  assert.deepEqual(objectTypes(sha).slice(31, 33), expectedBoundary);

  const refs = [
    `refs/heads/batch-edge ${sha} refs/heads/batch-edge ${ZERO}`,
    `refs/heads/other ${sha} refs/heads/${HOST} ${ZERO}`,
  ];
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', GUARD, 'pre-push', 'origin', 'https://example.invalid/repo.git'],
    { cwd: work, env, input: `${refs.join('\n')}\n`, encoding: 'utf8' },
  );
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /corp-guard \(pre-push\): 3 finding\(s\)/u);
  assert.match(result.stderr, /host: remote ref refs\/heads\/\[redacted\]/u);
  assert.doesNotMatch(result.stderr, /secret\.example\.invalid/u);
});
