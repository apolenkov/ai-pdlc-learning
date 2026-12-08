import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { lintRanges } from './pre-push-commitlint.ts';

const OWN = join(process.cwd(), 'scripts', 'pre-push-commitlint.ts');
const ZERO = '0'.repeat(40);
const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

await test('ranges: known remote sha, new ref, unknown remote sha, deleted ref', () => {
  const input = [
    `refs/heads/main ${A} refs/heads/main ${B}`,
    `refs/heads/new ${A} refs/heads/new ${ZERO}`,
    `refs/heads/force ${A} refs/heads/force ${'c'.repeat(40)}`,
    `(delete) ${ZERO} refs/heads/old ${B}`,
    'garbage',
    '',
  ].join('\n');
  assert.deepEqual(
    lintRanges(input, (sha) => sha === B),
    [{ from: B, to: A }, { to: A }, { to: A }],
  );
});

await test('a ref name with a no-break space is still checked', () => {
  const ref = 'refs/heads/fix/a\u00a0b';
  assert.deepEqual(
    lintRanges(`${ref} ${A} ${ref} ${ZERO}\n${ref} ${A} ${ref} ${B}\r\n`, (sha) => sha === B),
    [{ to: A }, { from: B, to: A }],
  );
});

const makeRepo = async (t: test.TestContext) => {
  const root = await mkdtemp(join(tmpdir(), 'pre-push-commitlint-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const env = { ...process.env } as Record<string, string | undefined>;
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  Object.assign(env, {
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.com',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.com',
  });
  const git = (...args: string[]): string => {
    const result = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', join(root, 'no-hooks'));
  const commit = (message: string): string => {
    git('commit', '-q', '--allow-empty', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  // A bare repository registered as a remote: a real server the script can query with ls-remote.
  const bare = (name: string): string => {
    const url = join(root, `${name}.git`);
    git('init', '-q', '--bare', url);
    git('remote', 'add', name, url);
    return url;
  };
  const run = (lines: string[], args: string[] = []): { status: number | null; stderr: string } =>
    spawnSync(process.execPath, ['--experimental-strip-types', OWN, ...args], {
      cwd: root,
      env,
      input: `${lines.join('\n')}\n`,
      encoding: 'utf8',
      stdio: ['pipe', 'ignore', 'pipe'],
    });
  const push = (lines: string[], args: string[] = []): number | null => run(lines, args).status;
  return { root, env, git, commit, bare, run, push };
};

await test('the review scope of the commits that change REVIEW.md is allowed, an unknown scope is not', async (t) => {
  const repo = await makeRepo(t);
  const known = repo.commit('docs(review): neutral reviewer routing line for public repositories');
  assert.equal(repo.push([`refs/heads/main ${known} refs/heads/main ${ZERO}`]), 0);
  const unknown = repo.commit('docs(unlisted): a scope that is not in the list');
  assert.equal(repo.push([`refs/heads/main ${unknown} refs/heads/main ${known}`]), 1);
});

await test('the first push to an empty repository lints the whole history, root included', async (t) => {
  const repo = await makeRepo(t);
  const root = repo.commit('docs(repo): first');
  const head = repo.commit('fix(site): second');
  assert.equal(repo.push([`refs/heads/main ${head} refs/heads/main ${ZERO}`]), 0);
  assert.equal(repo.push([`refs/heads/main ${root} refs/heads/main ${ZERO}`]), 0);
  repo.git('reset', '-q', '--hard', root);
  const bad = repo.commit('not a conventional message');
  assert.equal(repo.push([`refs/heads/main ${bad} refs/heads/main ${ZERO}`]), 1);
  // The remote has `root`: only the commit after it counts.
  assert.equal(repo.push([`refs/heads/main ${head} refs/heads/main ${root}`]), 0);
  assert.equal(repo.push([`refs/heads/main ${bad} refs/heads/main ${root}`]), 1);
});

await test('a bad root commit fails a new branch; a deleted ref sends nothing', async (t) => {
  const repo = await makeRepo(t);
  const root = repo.commit('bad root message');
  const head = repo.commit('fix(site): fine');
  assert.equal(repo.push([`refs/heads/main ${head} refs/heads/main ${ZERO}`]), 1);
  assert.equal(repo.push([`refs/heads/main ${head} refs/heads/main ${root}`]), 0);
  assert.equal(repo.push([`(delete) ${ZERO} refs/heads/x ${root}`]), 0);
  assert.equal(repo.push([`refs/heads/main ${'e'.repeat(40)} refs/heads/main ${ZERO}`]), 1);
});

// main carries a commit commitlint rejects; it is on the server, so a branch cut from main is not
// blamed for it: a new ref is checked over the commits the destination server does not have.
const repoWithBadCommitOnMain = async (t: test.TestContext) => {
  const repo = await makeRepo(t);
  const origin = repo.bare('origin');
  repo.commit('docs(repo): first');
  repo.commit('not a conventional message');
  const main = repo.commit('fix(site): third');
  repo.git('push', '-q', 'origin', 'main');
  repo.git('fetch', '-q', 'origin');
  return { ...repo, main, origin };
};

await test('a new branch off main passes when the bad commit is already on the server', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  const head = repo.commit('feat(site): own');
  assert.equal(
    repo.push([`refs/heads/x ${head} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    0,
  );
});

await test('a new branch fails on its own bad commit', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  repo.commit('feat(site): own');
  const head = repo.commit('bad own message');
  assert.equal(
    repo.push([`refs/heads/x ${head} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    1,
  );
});

await test('a new ref at a commit the server already has passes', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  assert.equal(
    repo.push([`refs/heads/x ${repo.main} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    0,
  );
});

await test('a bad commit that lives only on another remote fails a new branch of origin', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  repo.bare('other');
  repo.git('checkout', '-q', '-b', 'topic');
  const topic = repo.commit('bad topic message');
  repo.git('push', '-q', 'other', 'topic');
  repo.git('fetch', '-q', 'other');
  assert.equal(
    repo.push([`refs/heads/x ${topic} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    1,
  );
});

await test('the first push to an empty origin fails on a bad commit taken from another remote', async (t) => {
  const repo = await makeRepo(t);
  const origin = repo.bare('origin');
  repo.bare('other');
  repo.commit('docs(repo): first');
  const head = repo.commit('bad topic message');
  repo.git('push', '-q', 'other', 'main:topic');
  repo.git('fetch', '-q', 'other');
  assert.equal(repo.push([`refs/heads/x ${head} refs/heads/x ${ZERO}`], ['origin', origin]), 1);
});

await test('a tracking branch deleted on the server no longer hides its bad commit', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  repo.git('checkout', '-q', '-b', 'retired');
  const retired = repo.commit('bad retired message');
  repo.git('push', '-q', 'origin', 'retired');
  repo.git('fetch', '-q', 'origin');
  // Delete the branch on the server; the stale local origin/retired stays behind.
  repo.git('--git-dir', repo.origin, 'update-ref', '-d', 'refs/heads/retired');
  assert.notEqual(repo.git('rev-parse', '--verify', 'refs/remotes/origin/retired'), '');
  assert.equal(
    repo.push([`refs/heads/x ${retired} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    1,
  );
});

await test('an unreachable server fails the check and names the remote, never its address', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  const head = repo.commit('feat(site): own');
  const gone = join(repo.root, 'gone-server-address.git');
  const line = `refs/heads/x ${head} refs/heads/x ${ZERO}`;
  const named = repo.run([line], ['origin', gone]);
  assert.equal(named.status, 1);
  assert.match(named.stderr, /git ls-remote origin failed \(exit \d+\)/u);
  assert.ok(!named.stderr.includes('gone-server-address'), named.stderr);
  // A push straight to an address: the hook gets the address twice and prints neither.
  const byAddress = repo.run([line], [gone, gone]);
  assert.equal(byAddress.status, 1);
  assert.match(byAddress.stderr, /git ls-remote the push destination failed \(exit \d+\)/u);
  assert.ok(!byAddress.stderr.includes('gone-server-address'), byAddress.stderr);
});

// A deletion sends nothing and a known remote sha bounds its range: neither asks the server, so
// neither fails when it does not answer.
await test('a deletion and a push from a known remote sha do not depend on the server', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  const gone = ['origin', join(repo.root, 'gone.git')];
  assert.equal(repo.push([`(delete) ${ZERO} refs/heads/x ${repo.main}`], gone), 0);
  const good = repo.commit('feat(site): own');
  assert.equal(repo.push([`refs/heads/main ${good} refs/heads/main ${repo.main}`], gone), 0);
  const bad = repo.commit('bad own message');
  assert.equal(repo.push([`refs/heads/main ${bad} refs/heads/main ${repo.main}`], gone), 1);
});

// A remote sha this clone lacks gives no lower bound, like a new ref: the server list decides.
await test('a remote sha the clone lacks is checked against the server, like a new ref', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  const head = repo.commit('feat(site): own');
  const line = `refs/heads/x ${head} refs/heads/x ${'c'.repeat(40)}`;
  assert.equal(repo.push([line], ['origin', repo.origin]), 0);
  assert.equal(repo.push([line], ['origin', join(repo.root, 'gone.git')]), 1);
});

await test('a server listing more than 1 MiB of refs is still read', async (t) => {
  const repo = await repoWithBadCommitOnMain(t);
  const name = 'r'.repeat(200);
  const created = spawnSync('git', ['--git-dir', repo.origin, 'update-ref', '--stdin'], {
    env: repo.env,
    encoding: 'utf8',
    input: Array.from(
      { length: 5000 },
      (_, i) => `create refs/heads/many/${name}-${String(i)} ${repo.main}\n`,
    ).join(''),
  });
  assert.equal(created.status, 0, created.stderr);
  const listing = spawnSync('git', ['ls-remote', '--heads', '--tags', repo.origin], {
    cwd: repo.root,
    env: repo.env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(listing.status, 0, listing.stderr);
  assert.ok(
    listing.stdout.length > 1024 * 1024,
    `listing is ${String(listing.stdout.length)} bytes`,
  );
  const head = repo.commit('feat(site): own');
  assert.equal(
    repo.push([`refs/heads/x ${head} refs/heads/x ${ZERO}`], ['origin', repo.origin]),
    0,
  );
});

await test('a pushed branch that merges main is not blamed for the commits of main', async (t) => {
  const repo = await makeRepo(t);
  const origin = repo.bare('origin');
  repo.commit('docs(repo): first');
  repo.git('push', '-q', 'origin', 'main');
  repo.git('checkout', '-q', '-b', 'topic');
  const pushed = repo.commit('fix(site): topic');
  repo.git('push', '-q', 'origin', 'topic');
  repo.git('checkout', '-q', 'main');
  repo.commit('not a conventional message');
  repo.git('push', '-q', 'origin', 'main');
  repo.git('checkout', '-q', 'topic');
  repo.git('merge', '-q', '--no-ff', '--no-edit', 'main');
  const merged = repo.git('rev-parse', 'HEAD');
  const line = (sha: string): string => `refs/heads/topic ${sha} refs/heads/topic ${pushed}`;
  assert.equal(repo.push([line(merged)], ['origin', origin]), 0);
  // The branch's own commits are still checked.
  const bad = repo.commit('another bad message');
  assert.equal(repo.push([line(bad)], ['origin', origin]), 1);
  repo.git('reset', '-q', '--hard', merged);
  repo.git('commit', '-q', '--allow-empty', '--cleanup=verbatim', '-m', '  fix(site): indented');
  assert.equal(repo.push([line(repo.git('rev-parse', 'HEAD'))], ['origin', origin]), 1);
});
