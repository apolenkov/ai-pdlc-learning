#!/usr/bin/env node
/** Keep corporate addresses, mail and names out of this public repository. */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { matchPythonRegexes, validatePythonRegexes, type PythonRegexRule } from './python-regex.ts';

const ZERO = '0'.repeat(40);
const GUARD_BATCH_SIZE = 32;
const GUARD_BATCH_BYTES = 8 * 1024 * 1024;
const CONFIG = join(homedir(), '.config', 'customdev-learning');
type TextEncoding = 'utf-8' | 'utf-16le' | 'utf-16be';
const RUNS: Array<[RegExp, TextEncoding]> = [
  [new RegExp(String.raw`(?:[\t\x20-\x7e]|[\xd0\xd1][\x80-\xbf]){4,}`, 'gu'), 'utf-8'],
  [new RegExp(String.raw`(?:[\t\x20-\x7e]\x00|[\x00-\x5f]\x04){4,}`, 'gu'), 'utf-16le'],
  [new RegExp(String.raw`(?:\x00[\t\x20-\x7e]|\x04[\x00-\x5f]){4,}`, 'gu'), 'utf-16be'],
];
const LITERAL_RUN = /(['"`])[^'"`\n]{0,80}\1(?:\s*[,+]\s*(['"`])[^'"`\n]{0,80}\2)+/gu;
const LITERAL = /(['"`])([^'"`\n]{0,80})\1/gu;

type Rule = PythonRegexRule & { line: number };
type GitOptions = { input?: Buffer; encoding?: BufferEncoding };

function git(args: string[], options: GitOptions = {}): Buffer {
  const result = execFileSync('git', args, {
    input: options.input,
    encoding: options.encoding,
    maxBuffer: 512 * 1024 * 1024,
    stdio: options.input ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
  });
  return Buffer.isBuffer(result) ? result : Buffer.from(result);
}

function decode(bytes: Buffer): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function loadRules(): Rule[] {
  const path = process.env.CORP_GUARD_STOPLIST ?? join(CONFIG, 'stoplist.tsv');
  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    throw new Error(
      `corp-guard: stop list not found (${path}); the check cannot run. Without a stop list set CORP_GUARD_STOPLIST=none, see CONTRIBUTING.md`,
    );
  }

  const rules: Rule[] = [];
  source.split(/\r?\n/u).forEach((line, index) => {
    if (!line.trim() || line.startsWith('#')) return;
    const separator = line.indexOf('\t');
    if (separator < 0)
      throw new Error(`corp-guard: ${path}:${index + 1}: expected label<TAB>regex`);
    const rawLabel = line.slice(0, separator);
    const label = rawLabel.startsWith('CS:') ? rawLabel.slice(3) : rawLabel;
    const flags = rawLabel.startsWith('CS:') ? 'gm' : 'gim';
    rules.push({ label, pattern: line.slice(separator + 1), flags, line: index + 1 });
  });
  if (!rules.length) throw new Error(`corp-guard: stop list ${path} is empty`);
  const invalidRule = validatePythonRegexes(rules);
  if (invalidRule !== undefined) {
    const line = rules[invalidRule]?.line ?? invalidRule + 1;
    throw new Error(`corp-guard: ${path}:${line}: invalid Python regex; refusing to pass`);
  }
  return rules;
}

function loadAllow(): Set<string> {
  const path = process.env.CORP_GUARD_ALLOW ?? join(CONFIG, 'guard-allow.tsv');
  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    return new Set();
  }
  const allow = new Set<string>();
  source.split(/\r?\n/u).forEach((line, index) => {
    if (!line.trim() || line.startsWith('#')) return;
    const sha = line.split('\t', 1)[0] ?? '';
    if (!/^[0-9a-f]{40}$/u.test(sha)) {
      throw new Error(`corp-guard: ${path}:${index + 1}: expected <40-hex blob id><TAB>note`);
    }
    allow.add(sha);
  });
  return allow;
}

function latin1(buffer: Buffer): string {
  return Array.from(buffer, (byte) => String.fromCharCode(byte)).join('');
}

function utf16Text(blob: Buffer): string | undefined {
  if (blob.length >= 2 && blob[0] === 0xff && blob[1] === 0xfe) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(blob.subarray(2));
  }
  if (blob.length >= 2 && blob[0] === 0xfe && blob[1] === 0xff) {
    return new TextDecoder('utf-16be', { fatal: false }).decode(blob.subarray(2));
  }
  const head = blob.subarray(0, 8192);
  const even = head.filter((_, index) => index % 2 === 0);
  const odd = head.filter((_, index) => index % 2 === 1);
  const evenZeros = even.filter((byte) => byte === 0).length;
  const oddZeros = odd.filter((byte) => byte === 0).length;
  if (head.length >= 8 && oddZeros > 0.3 * odd.length && evenZeros < 0.05 * even.length) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(
      blob.subarray(0, blob.length - (blob.length % 2)),
    );
  }
  if (head.length >= 8 && evenZeros > 0.3 * even.length && oddZeros < 0.05 * odd.length) {
    return new TextDecoder('utf-16be', { fatal: false }).decode(
      blob.subarray(0, blob.length - (blob.length % 2)),
    );
  }
  return undefined;
}

function byteRuns(blob: Buffer, pattern: RegExp, encoding: TextEncoding): string {
  const raw = latin1(blob);
  const matches = [...raw.matchAll(pattern)];
  return matches
    .map((match) =>
      new TextDecoder(encoding, { fatal: false }).decode(Buffer.from(match[0], 'latin1')),
    )
    .join('\n');
}

function joinedLiterals(source: string): string {
  const joined: string[] = [];
  for (const run of source.matchAll(LITERAL_RUN)) {
    const pieces = [...run[0].matchAll(LITERAL)].map((match) => match[2] ?? '');
    joined.push(pieces.join(''));
  }
  return joined.join('\n');
}

function textViews(blob: Buffer): string[] {
  if (!blob.includes(0)) {
    const source = decode(blob);
    return [source, joinedLiterals(source)];
  }
  const runs = RUNS.map(([pattern, encoding]) => byteRuns(blob, pattern, encoding));
  const wholeText = utf16Text(blob);
  return wholeText === undefined ? runs : [wholeText, ...runs];
}

class Guard {
  readonly rules = loadRules();
  readonly allow = loadAllow();
  readonly findings = new Set<string>();

  check(text: string, where: string): void {
    const [match, context] = matchPythonRegexes(this.rules, [text, where], [1]);
    if (!match || !context) throw new Error('corp-guard: invalid Python regex adapter response');
    for (const label of match.labels) this.findings.add(`${label}: ${context.redacted}`);
  }

  checkName(text: string, kind: string): void {
    this.checkNames([{ text, kind }]);
  }

  checkNames(entries: readonly { text: string; kind: string }[]): void {
    if (entries.length === 0) return;
    const matches = matchPythonRegexes(
      this.rules,
      entries.map(({ text }) => text),
      entries.map((_, index) => index),
    );
    entries.forEach(({ kind }, index) => {
      const match = matches[index];
      if (!match) throw new Error('corp-guard: invalid Python regex adapter response');
      for (const label of match.labels) this.findings.add(`${label}: ${kind} ${match.redacted}`);
    });
  }

  checkBytes(bytes: Buffer, where: string): void {
    this.checkByteBatch([{ bytes, where }]);
  }

  checkByteBatch(entries: readonly { bytes: Buffer; where: string }[]): void {
    const texts: string[] = [];
    const redactIndexes: number[] = [];
    const ranges: Array<{ start: number; end: number; context: number }> = [];
    for (const { bytes, where } of entries) {
      const views = textViews(bytes);
      const start = texts.length;
      texts.push(...views);
      const context = texts.length;
      texts.push(where);
      redactIndexes.push(context);
      ranges.push({ start, end: context, context });
    }
    if (texts.length === 0) return;
    const matches = matchPythonRegexes(this.rules, texts, redactIndexes);
    for (const { start, end, context } of ranges) {
      const redactedContext = matches[context];
      if (!redactedContext) throw new Error('corp-guard: invalid Python regex adapter response');
      for (let index = start; index < end; index++) {
        const match = matches[index];
        if (!match) throw new Error('corp-guard: invalid Python regex adapter response');
        for (const label of match.labels)
          this.findings.add(`${label}: ${redactedContext.redacted}`);
      }
    }
  }

  checkBlob(sha: string, bytes: Buffer, where: string): void {
    if (!this.allow.has(sha)) this.checkBytes(bytes, where);
  }

  checkBlobBatch(entries: readonly { sha: string; bytes: Buffer; where: string }[]): void {
    this.checkByteBatch(entries.filter(({ sha }) => !this.allow.has(sha)));
  }

  finish(mode: string): number {
    if (!this.findings.size) return 0;
    process.stderr.write(
      `corp-guard (${mode}): ${this.findings.size} finding(s); replace with neutral values, see README\n`,
    );
    for (const finding of [...this.findings].sort()) process.stderr.write(`  ${finding}\n`);
    return 1;
  }
}

function identities(guard: Guard): void {
  for (const variable of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    const value = decode(git(['var', variable]))
      .trim()
      .replace(/\s+\d+\s+[+-]\d{4}$/u, '');
    guard.check(value, variable.toLowerCase().replaceAll('_', ' '));
  }
}

function preCommit(): number {
  const guard = new Guard();
  identities(guard);
  const entries = git(['diff', '--cached', '--raw', '-z', '--no-abbrev', '--diff-filter=ACMRT'])
    .toString('binary')
    .split('\0');
  let index = 0;
  const names: Array<{ text: string; kind: string }> = [];
  let blobs: Array<{ sha: string; bytes: Buffer; where: string }> = [];
  let blobBytes = 0;
  while (index < entries.length - 1) {
    const header = entries[index];
    if (!header) break;
    const [, mode, , sha, status] = header.split(/\s+/u);
    if (!mode || !sha || !status) break;
    const pathIndex = status[0] === 'R' || status[0] === 'C' ? index + 2 : index + 1;
    const path = entries[pathIndex];
    if (path === undefined) break;
    index += status[0] === 'R' || status[0] === 'C' ? 3 : 2;
    const filePath = Buffer.from(path, 'binary').toString('utf8');
    names.push({ text: filePath, kind: 'path' });
    if (mode !== '160000') {
      const bytes = git(['cat-file', 'blob', sha]);
      blobs.push({ sha, bytes, where: filePath });
      blobBytes += bytes.length;
    }
    if (blobs.length >= GUARD_BATCH_SIZE || blobBytes >= GUARD_BATCH_BYTES) {
      guard.checkBlobBatch(blobs);
      blobs = [];
      blobBytes = 0;
    }
  }
  guard.checkNames(names);
  guard.checkBlobBatch(blobs);
  return guard.finish('pre-commit');
}

function commitMessage(path: string): number {
  const guard = new Guard();
  guard.checkBytes(readFileSync(path), 'commit message');
  return guard.finish('commit-msg');
}

function published(remote: string, url: string): string[] {
  let fetchUrl: string;
  let pushUrl: string;
  try {
    fetchUrl = decode(git(['remote', 'get-url', remote])).trim();
    pushUrl = decode(git(['remote', 'get-url', '--push', remote])).trim();
  } catch {
    return [];
  }
  if (url !== fetchUrl && url !== pushUrl) return [];
  let listing: string;
  try {
    listing = decode(git(['ls-remote', '--heads', '--tags', url]));
  } catch {
    return [];
  }
  const shas = [
    ...new Set(
      listing
        .split('\n')
        .filter(Boolean)
        .map((line) => line.split('\t', 1)[0] ?? ''),
    ),
  ].sort();
  if (!shas.length) return [];
  const known = decode(
    git(['cat-file', '--batch-check=%(objectname) %(objecttype)'], {
      input: Buffer.from(`${shas.join('\n')}\n`),
    }),
  );
  return known.split('\n').flatMap((line) => {
    const [sha, type] = line.split(' ');
    return sha && (type === 'commit' || type === 'tag') ? [`^${sha}`] : [];
  });
}

function pathsInTree(tree: string): string[] {
  return git(['ls-tree', '-r', '-t', '-z', '--name-only', tree])
    .toString('binary')
    .split('\0')
    .filter(Boolean)
    .map((path) => Buffer.from(path, 'binary').toString('utf8'));
}

function collectPushRange(
  range: string[],
  remoteRef: string,
  paths: Set<string>,
  blobs: Map<string, string>,
  commitChecks: Array<{ bytes: Buffer; where: string }>,
): void {
  const commits = decode(git(['rev-list', ...range]))
    .trim()
    .split('\n')
    .filter(Boolean);
  for (const sha of commits) {
    const commit = git(['cat-file', 'commit', sha]);
    commitChecks.push({ bytes: commit, where: `commit ${sha.slice(0, 12)}` });
    const rootTree = /^tree ([0-9a-f]+)/mu.exec(commit.toString('utf8'))?.[1];
    if (rootTree) for (const path of pathsInTree(rootTree)) paths.add(path);
  }
  const objects = git(['rev-list', '--objects', '--no-object-names', ...range]);
  const types = decode(
    git(['cat-file', '--batch-check=%(objectname) %(objecttype)'], { input: objects }),
  );
  for (const line of types.split('\n')) {
    const [sha, type] = line.split(' ');
    if (sha && type === 'blob' && !blobs.has(sha)) blobs.set(sha, remoteRef);
  }
}

function checkTag(
  sha: string,
  ref: string,
  tagChecks: Array<{ bytes: Buffer; where: string }>,
): { type: string; target: string } {
  let current = sha;
  while (true) {
    const response = git(['cat-file', '-t', current]).toString('utf8').trim();
    if (response !== 'tag') return { type: response, target: current };
    const data = git(['cat-file', 'tag', current]);
    tagChecks.push({ bytes: data, where: `tag object of ${ref}` });
    const firstLine = data.toString('utf8').split('\n', 1)[0] ?? '';
    const target = firstLine.split(' ')[1];
    if (!target) throw new Error(`corp-guard: malformed tag object for ${ref}`);
    current = target;
  }
}

function checkPushedBlobs(guard: Guard, blobs: Map<string, string>): void {
  if (blobs.size) {
    const input = Buffer.from(`${[...blobs.keys()].join('\n')}\n`);
    const proc = spawnSync('git', ['cat-file', '--batch'], { input, maxBuffer: 512 * 1024 * 1024 });
    if (proc.error && 'code' in proc.error && proc.error.code === 'ENOBUFS') {
      throw new Error('corp-guard: pushed blob batch exceeded the 512 MiB output limit');
    }
    if (proc.error)
      throw new Error(`corp-guard: cannot start git cat-file --batch: ${proc.error.message}`);
    if (proc.status !== 0) throw new Error(decode(proc.stderr ?? Buffer.alloc(0)));
    let offset = 0;
    let batch: Array<{ sha: string; bytes: Buffer; where: string }> = [];
    let batchBytes = 0;
    for (const [sha, ref] of blobs) {
      const headerEnd = proc.stdout.indexOf(10, offset);
      const header = proc.stdout.subarray(offset, headerEnd).toString('utf8').split(' ');
      const size = Number(header[2]);
      if (!Number.isFinite(size))
        throw new Error(`corp-guard: cannot read object ${sha.slice(0, 12)}`);
      const start = headerEnd + 1;
      const bytes = proc.stdout.subarray(start, start + size);
      batch.push({
        sha,
        bytes,
        where: `blob ${sha.slice(0, 12)} (pushed to ${ref})`,
      });
      batchBytes += bytes.length;
      offset = start + size + 1;
      if (batch.length >= GUARD_BATCH_SIZE || batchBytes >= GUARD_BATCH_BYTES) {
        guard.checkBlobBatch(batch);
        batch = [];
        batchBytes = 0;
      }
    }
    guard.checkBlobBatch(batch);
  }
}

function prePush(stdin: string, remote: string, url: string): number {
  const guard = new Guard();
  const exclude = published(remote, url);
  const paths = new Set<string>();
  const blobs = new Map<string, string>();
  const names: Array<{ text: string; kind: string }> = [];
  const commitChecks: Array<{ bytes: Buffer; where: string }> = [];
  const tagChecks: Array<{ bytes: Buffer; where: string }> = [];
  for (const line of stdin.split('\n')) {
    const parts = line.replace(/^[ \t\r]+|[ \t\r]+$/gu, '').split(/[ \t]+/u);
    if (parts.length !== 4) continue;
    const localRef = parts[0];
    const localSha = parts[1];
    const remoteRef = parts[2];
    const remoteSha = parts[3];
    if (!localRef || !localSha || !remoteRef || !remoteSha) continue;
    names.push({ text: localRef, kind: 'local ref' }, { text: remoteRef, kind: 'remote ref' });
    if (localSha === ZERO) continue;
    const tagged = checkTag(localSha, remoteRef, tagChecks);
    if (tagged.type === 'tree') for (const path of pathsInTree(tagged.target)) paths.add(path);
    const known =
      remoteSha !== ZERO &&
      spawnSync('git', ['cat-file', '-e', remoteSha], { stdio: 'ignore' }).status === 0;
    const range = known ? [localSha, `^${remoteSha}`] : [localSha, ...exclude];
    collectPushRange(range, remoteRef, paths, blobs, commitChecks);
  }
  names.push(...[...paths].map((path) => ({ text: path, kind: 'path' })));
  guard.checkNames(names);
  guard.checkByteBatch([...tagChecks, ...commitChecks]);
  checkPushedBlobs(guard, blobs);
  return guard.finish('pre-push');
}

function usage(): string {
  return 'corp-guard: pre-commit | commit-msg FILE | pre-push REMOTE URL';
}

function main(argv: string[]): number {
  const mode = argv[2] ?? '';
  if (
    ['pre-commit', 'commit-msg', 'pre-push'].includes(mode) &&
    process.env.CORP_GUARD_STOPLIST === 'none'
  ) {
    if (!existsSync(join(CONFIG, 'stoplist.tsv'))) {
      process.stderr.write(`corp-guard (${mode}): skipped, CORP_GUARD_STOPLIST=none\n`);
      return 0;
    }
    process.stderr.write(
      'corp-guard: CORP_GUARD_STOPLIST=none ignored, the stop list at ~/.config/customdev-learning/stoplist.tsv is used\n',
    );
    delete process.env.CORP_GUARD_STOPLIST;
  }
  if (mode === 'pre-commit') return preCommit();
  if (mode === 'commit-msg' && argv[3]) return commitMessage(argv[3]);
  if (mode === 'pre-push') return prePush(readFileSync(0, 'utf8'), argv[3] ?? '', argv[4] ?? '');
  process.stderr.write(`${usage()}\n`);
  return 2;
}

try {
  process.exitCode = main(process.argv);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
