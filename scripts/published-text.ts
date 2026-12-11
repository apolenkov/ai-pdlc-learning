// What the published text of the course must not carry, checked on the built site as it is uploaded
// (players, subtitles and scripts included): build markers, other owner routes, internal names.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { walk } from './site-requests.ts';

/* The public edition names no internal Jira project, GitLab group, request system, LLM provider or model.
   The names themselves are not published: the check compares sha256 of every word (whole, by hyphen parts,
   without trailing digits; as written and in lower case) with fingerprints kept outside Git. */
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

const FINGERPRINT = /^[0-9a-f]{64}$/u;
const DEFAULT_FILE = '.config/customdev-learning/internal-names.sha256';

/** The private internal-name fingerprints, or null when the caller must skip internal names. */
export const loadInternalNameFingerprints = async (
  // The environment is explicit: tests can point HOME and the fingerprint file anywhere.
  env: NodeJS.ProcessEnv,
): Promise<ReadonlySet<string> | null> => {
  const home = env.HOME || homedir();
  const path = env.CORP_GUARD_FINGERPRINTS || join(home, DEFAULT_FILE);
  let content: string;
  try {
    content = await readFile(path, 'utf8');
  } catch (error) {
    // Only a missing file may be skipped; an unreadable one fails.
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    if (env.CORP_GUARD_STOPLIST === 'none') return null;
    throw new Error(
      `internal-name fingerprints not found at ${path}: set CORP_GUARD_FINGERPRINTS to the file ` +
        'or CORP_GUARD_STOPLIST=none to skip internal-name checks',
      { cause: error },
    );
  }
  const fingerprints = new Set<string>();
  for (const line of content.split(/\r?\n/u)) {
    const value = line.trim();
    if (!value) continue;
    // The line itself is never named: a malformed line may be a private name.
    if (!FINGERPRINT.test(value))
      throw new Error(`internal-name fingerprints at ${path} has a line that is not a SHA-256`);
    fingerprints.add(value);
  }
  if (fingerprints.size === 0)
    throw new Error(`internal-name fingerprints file at ${path} is empty`);
  return fingerprints;
};

export const hasInternalName = (
  text: string,
  fingerprints: ReadonlySet<string> = new Set(),
): boolean => {
  const seen = new Set<string>();
  for (const token of text.split(/[^\p{L}\p{N}-]+/u))
    for (const part of [token, ...token.split('-')]) {
      const base = part.replace(/\d+$/u, '');
      for (const variant of [base, base.toLowerCase()]) {
        if (!variant || seen.has(variant)) continue;
        seen.add(variant);
        if (fingerprints.has(sha256(variant))) return true;
      }
    }
  return false;
};

/* Real internal hosts are not named here: corp-guard checks them from the stop list outside Git. */
export const FORBIDDEN_TEXT = [
  /__COURSE_ROOT__/u,
  // Public addresses of the course and its example repositories are allowed; any other owner route is not,
  // including a name that continues after dots (`ai-pdlc-learning.archive`, `..archive`). A clone address may end in `.git`.
  // The media release keeps its pre-rename repository path: GitHub redirects it, and the site is built before the rename.
  /apolenkov(?!\.github\.io\/ai-pdlc-learning-site\/|\/ai-pdlc-learning\/releases\/(?:download|tag)\/media-v1(?![\w-])|\/(?:ai-pdlc-learning-site|ai-pdlc-learning-stage-(?:1|2|3|4-code|4-requirements)|git-markdown-intent)(?:\.git)?(?![\w-]|\.+[\w-]))/u,
  /enabling-team/u,
  /protected-maps/u,
  /encrypted-payload/u,
] as const;

/* Media and binary documents: their bytes are not text (films and pictures are checked by OCR before release). */
const BINARY = /\.(?:png|webp|jpe?g|gif|ico|docx|pdf|mp4|webm|mp3|m4a|wav|woff2?|ttf|zip|tar)$/iu;

/**
 * Internal names in the text files Git tracks under the given folders, as «file: internal name». Subtitles,
 * chapters and player texts reach the site only with the films, which a local build leaves out.
 */
export const sourceNameProblems = async (
  root: string,
  folders: readonly string[],
  fingerprints: ReadonlySet<string>,
): Promise<string[]> => {
  const list = execFileSync('git', ['-C', root, 'ls-files', '-z', '--', ...folders], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const files = list.split('\0').filter((file) => file && !BINARY.test(file));
  // Nothing to read at all (a mistyped folder) must not pass as «nothing found».
  if (files.length === 0) throw new Error(`no tracked text files in ${folders.join(', ')}`);
  const problems: string[] = [];
  for (const file of files)
    if (hasInternalName(await readFile(resolve(root, file), 'utf8'), fingerprints))
      problems.push(`${file}: internal name`);
  return problems;
};

/** Every forbidden marker, route or internal name in the text files of a built site, as «file: rule». */
export const publishedTextProblems = async (
  siteDir: string,
  fingerprints: ReadonlySet<string> = new Set(),
): Promise<string[]> => {
  const problems: string[] = [];
  for (const file of (await walk(siteDir)).sort()) {
    if (BINARY.test(file)) continue;
    const text = await readFile(file, 'utf8');
    const name = relative(siteDir, file);
    for (const pattern of FORBIDDEN_TEXT)
      if (pattern.test(text)) problems.push(`${name}: ${pattern}`);
    if (hasInternalName(text, fingerprints)) problems.push(`${name}: internal name`);
  }
  return problems;
};
