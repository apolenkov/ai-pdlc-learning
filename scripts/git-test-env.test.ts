import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isolatedGitEnv } from './git-test-env.ts';

await test('every GIT_* variable is dropped, the rest is kept and the configuration is pinned', () => {
  const base = {
    PATH: '/usr/bin',
    HOME: '/home/learner',
    GIT_DIR: '/real/.git',
    GIT_WORK_TREE: '/real',
    GIT_INDEX_FILE: '/real/.git/index',
    GIT_OBJECT_DIRECTORY: '/real/.git/objects',
    GIT_AUTHOR_NAME: 'Real Author',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.bare',
    GIT_CONFIG_VALUE_0: 'true',
    GIT_CONFIG_GLOBAL: '/home/learner/.gitconfig',
  };
  assert.deepEqual(isolatedGitEnv(base), {
    PATH: '/usr/bin',
    HOME: '/home/learner',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.excludesFile',
    GIT_CONFIG_VALUE_0: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
  });
  assert.equal(base.GIT_DIR, '/real/.git', 'the given environment is not changed');
});

await test('git in a scratch directory leaves the repository that GIT_DIR points at alone', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'git-test-env-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const clean = isolatedGitEnv();
  const git = (cwd: string, env: NodeJS.ProcessEnv, ...args: string[]) =>
    execFileSync('git', args, {
      cwd,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const real = join(root, 'real');
  const scratch = join(root, 'scratch');
  git(root, clean, 'init', '-q', '-b', 'main', real);
  git(
    real,
    clean,
    '-c',
    'user.name=Real',
    '-c',
    'user.email=real@example.invalid',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'real',
  );
  await mkdir(scratch);

  // What a caller with GIT_DIR in its environment hands to the tests. Without the helper the scratch
  // directory is the real repository: neither the working directory nor -C changes that.
  const hook = { ...clean, GIT_DIR: join(real, '.git') };
  assert.equal(git(scratch, hook, 'rev-parse', '--absolute-git-dir'), join(real, '.git'));

  const env = isolatedGitEnv(hook);
  git(root, env, 'init', '-q', '-b', 'main', scratch);
  git(scratch, env, 'config', 'user.name', 'Scratch');
  git(scratch, env, 'config', 'user.email', 'scratch@example.invalid');
  git(scratch, env, 'commit', '-q', '--allow-empty', '-m', 'scratch');
  assert.equal(git(scratch, env, 'rev-parse', '--absolute-git-dir'), join(scratch, '.git'));
  assert.equal(git(scratch, env, 'log', '--format=%s'), 'scratch');

  assert.equal(git(real, clean, 'log', '--all', '--format=%s'), 'real');
  assert.doesNotMatch(git(real, clean, 'config', '--local', '--list'), /Scratch|scratch@/u);
});

await test('the global ignore file of the machine does not hide files from git in a scratch directory', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'git-test-env-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  // A developer machine that ignores .env or node_modules globally: git reads this file from
  // $HOME/.config/git/ignore, with or without a global configuration file.
  const home = join(root, 'home');
  const scratch = join(root, 'scratch');
  await mkdir(join(home, '.config', 'git'), { recursive: true });
  await writeFile(join(home, '.config', 'git', 'ignore'), 'hidden.txt\n');
  await mkdir(scratch);
  await writeFile(join(scratch, 'hidden.txt'), 'x');
  const { PATH } = process.env;
  const machine = { PATH, HOME: home };
  const git = (env: NodeJS.ProcessEnv, ...args: string[]) =>
    execFileSync('git', args, {
      cwd: scratch,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  git(isolatedGitEnv(machine), 'init', '-q', '-b', 'main');

  // Pinning only the configuration files leaves the machine in charge of the ignored files.
  const configOnly = { ...machine, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  assert.equal(git(configOnly, 'status', '--short'), '');
  assert.equal(git(isolatedGitEnv(machine), 'status', '--short'), '?? hidden.txt\n');
});
