import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * pre-push: commitlint over exactly the commits a push sends. A ref whose remote sha this
 * repository has is checked from that sha, without the commits that the remote-tracking `main` of
 * the destination already holds: a merge of `main` brings messages this push did not write. A new ref, or a remote sha this clone lacks, is
 * checked over the commits the destination server does not have yet, listed by one
 * `git ls-remote` that runs only then: a deletion and a push from a known remote sha never ask
 * the server. When the local clone lags behind the server the check covers more commits, never
 * fewer, so it stays strict and `git fetch` is what narrows it again. An empty server, or a run
 * without arguments where the server is unknown, is checked over the whole history, root commit
 * included. Deleted refs send no commits. A server that does not answer fails the check; the
 * message names the remote, never its address, which may carry credentials.
 */
const ZERO = '0'.repeat(40);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// spawnSync stops at 1 MiB of output by default and reports it as a failure: a server with many
// refs lists more than that.
const MAX_BUFFER = 256 * 1024 * 1024;

export interface LintRange {
  from?: string;
  to: string;
}

export const lintRanges = (input: string, known: (sha: string) => boolean): LintRange[] => {
  const ranges: LintRange[] = [];
  for (const line of input.split('\n')) {
    // Git separates the four fields by one ASCII space; a ref name may hold any other blank, such
    // as U+00A0, so splitting on \s would drop that ref and leave its commits unchecked.
    const parts = line.replace(/^[ \t\r]+|[ \t\r]+$/gu, '').split(/[ \t]+/u);
    if (parts.length !== 4) continue;
    const [, local = ZERO, , remote = ZERO] = parts;
    if (local === ZERO) continue;
    ranges.push(remote !== ZERO && known(remote) ? { from: remote, to: local } : { to: local });
  }
  return ranges;
};

interface GitResult {
  status: number | null;
  out: string;
  /** Why git could not run or was stopped (spawn error, output over MAX_BUFFER); no arguments. */
  error?: string;
}

const git = (args: string[], input?: string): GitResult => {
  const result = spawnSync(
    'git',
    args,
    input === undefined
      ? { encoding: 'utf8', maxBuffer: MAX_BUFFER }
      : { encoding: 'utf8', maxBuffer: MAX_BUFFER, input },
  );
  // Trailing only: a message with a blank before its header must reach commitlint as it is.
  const out = result.stdout.trimEnd();
  return result.error === undefined
    ? { status: result.status, out }
    : { status: result.status, out, error: result.error.message };
};

const commitlint = (args: string[], input?: string): boolean =>
  spawnSync(
    resolve(ROOT, 'node_modules', '.bin', 'commitlint'),
    ['--config', resolve(ROOT, 'commitlint.config.ts'), ...args],
    input === undefined ? { stdio: 'inherit' } : { input, stdio: ['pipe', 'inherit', 'inherit'] },
  ).status === 0;

/**
 * The commits the push destination has right now: one `git ls-remote --heads --tags`, the shas it
 * lists, peeled to commits where the listing names a tag, and only those of them this repository
 * has the object for — a server ref the clone never fetched hides nothing, its commits stay in
 * the check. `failure` when `git ls-remote` failed: its exit code, or why git did not finish.
 */
const serverCommits = (target: string): { commits: string[] } | { failure: string } => {
  const listed = git(['ls-remote', '--heads', '--tags', target]);
  if (listed.status !== 0) {
    return {
      failure:
        listed.status === null ? (listed.error ?? 'no exit code') : `exit ${String(listed.status)}`,
    };
  }
  const shas = [...new Set(listed.out.split('\n').map((line) => line.split('\t')[0] ?? ''))].filter(
    Boolean,
  );
  if (shas.length === 0) return { commits: [] };
  const queries = shas.map((sha) => `${sha}\n${sha}^{}`).join('\n');
  const checked = git(['cat-file', '--batch-check'], `${queries}\n`);
  if (checked.status !== 0) return { commits: [] };
  const lines = checked.out.split('\n');
  const commits: string[] = [];
  shas.forEach((sha, index) => {
    // `git cat-file --batch-check` answers one line per query, in order: the raw sha and its
    // peeled form for each ref; `<sha> missing` means the clone does not have that ref's object.
    const [, type] = lines[2 * index]?.split(' ') ?? [];
    if (type === undefined || type === 'missing') return;
    const [peeledSha, peeledType] = lines[2 * index + 1]?.split(' ') ?? [];
    commits.push(peeledType === 'commit' && peeledSha !== undefined ? peeledSha : sha);
  });
  return { commits };
};

/** The remote for a message: a plain remote name as is; a URL or a path, which may carry
 * credentials, only as a fixed phrase. */
const destination = (remote: string | undefined): string =>
  remote !== undefined && /^[\w.-]+$/u.test(remote) ? remote : 'the push destination';

/** Lints every commit that `to` reaches and none of `known` does, merge messages ignored. */
const lintAhead = (to: string, known: string[]): boolean => {
  const ahead = git(['rev-list', '--reverse', '--stdin'], `${to}\n--not\n${known.join('\n')}\n`);
  if (ahead.status !== 0) return false;
  let ok = true;
  for (const sha of ahead.out.split('\n').filter(Boolean)) {
    const message = git(['log', '-1', '--format=%B', sha]);
    if (message.status !== 0) return false;
    ok = commitlint([], message.out) && ok;
  }
  return ok;
};

/** The remote-tracking `main` of the destination, when it is a named remote that has one. A stale
 * copy excludes fewer commits, so the check only gets stricter. */
const trackedMain = (remote: string | undefined): string | undefined => {
  if (remote === undefined || !/^[\w.-]+$/u.test(remote)) return undefined;
  const found = git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/main^{commit}`]);
  return found.status === 0 ? found.out : undefined;
};

/**
 * Lints one range; returns false on any failure, including a commit that cannot be read. `server`
 * is what the push destination has, used for a new ref only; it is empty when the destination is
 * unknown or empty.
 */
export const lintRange = (range: LintRange, server: string[] = [], base?: string): boolean => {
  const to = git(['rev-parse', '--verify', `${range.to}^{commit}`]);
  if (to.status !== 0) return false;
  if (range.from) {
    return base === undefined
      ? commitlint(['--from', range.from, '--to', to.out])
      : lintAhead(to.out, [range.from, base]);
  }
  // A new ref: the commits the destination server already has are not ours to check, so a branch
  // cut from main is not blamed for old commits. Everything else is — including commits that live
  // only on some other remote. The shas go through stdin: a server can hold more refs than a
  // command line comfortably fits.
  if (server.length > 0) return lintAhead(to.out, server);
  // The server has no refs, or was not given: the first push to an empty repository — lint the
  // whole history, root included.
  let ok = true;
  for (const root of git(['rev-list', '--max-parents=0', to.out]).out.split('\n').filter(Boolean)) {
    const message = git(['log', '-1', '--format=%B', root]);
    ok = commitlint([], message.out) && ok;
    if (root !== to.out) ok = commitlint(['--from', root, '--to', to.out]) && ok;
  }
  return ok;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [remote, url] = process.argv.slice(2);
  const target = url ?? remote;
  const ranges = lintRanges(
    readFileSync(0, 'utf8'),
    (sha) => git(['cat-file', '-e', sha]).status === 0,
  );
  // The server is asked only for a range without a known remote sha: a deletion sends nothing and
  // a known remote sha bounds its range, so neither depends on the server answering.
  let server: string[] = [];
  if (target !== undefined && ranges.some((range) => range.from === undefined)) {
    const listed = serverCommits(target);
    if ('failure' in listed) {
      process.stderr.write(
        `pre-push-commitlint: git ls-remote ${destination(remote)} failed (${listed.failure}): the pushed commits cannot be checked against the server\n`,
      );
      process.exit(1);
    }
    server = listed.commits;
  }
  let ok = true;
  const base = trackedMain(remote);
  for (const range of ranges) ok = lintRange(range, server, base) && ok;
  process.exitCode = ok ? 0 : 1;
}
