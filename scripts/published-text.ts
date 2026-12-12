// What the published text of the course must not carry, checked on the built site as it is uploaded
// (players, subtitles and scripts included): build markers, other owner routes, internal names.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { ATTRIBUTE, decodeEntities, TAG, walk } from './site-requests.ts';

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

// Keep the existing public routes and their text boundaries, including the pre-rename example name.
const OWNER_ROUTE =
  /apolenkov(?!\.github\.io\/ai-pdlc-learning(?:-site)?\/|\/(?:ai-pdlc-learning(?:-site)?|ai-pdlc-learning-stage-(?:1|2|3|4-code|4-requirements)|git-markdown-intent)(?:\.git)?(?![\w-]|\.+[\w-]))/u;

/* Real internal hosts are not named here: corp-guard checks them from the stop list outside Git. */
export const FORBIDDEN_TEXT = [
  /__COURSE_ROOT__/u,
  OWNER_ROUTE,
  /enabling-team/u,
  /protected-maps/u,
  /encrypted-payload/u,
] as const;

const MARKDOWN_ALIAS = 'ai-pdlc-learning-git-markdown-intent';
const GITHUB_OWNER = 'https://github.com/apolenkov/';
// Keep markup separate from prose before interpreting HTML character references.
const TAG_OR_TEXT = new RegExp(`${TAG.source}|[^<]+`, TAG.flags);
const PROSE_TOKEN = /[^\s"'\x60<>«»“”]+/gu;
const PROSE_SEPARATOR = /[\s"'\x60<>«»“”]/u;
const HTML_PROSE_REFERENCE =
  /&(?:#(\d+);?|#[xX]([\da-fA-F]+);?|(?:nbsp|NonBreakingSpace|ensp|emsp|emsp13|emsp14|numsp|puncsp|thinsp|ThinSpace|hairsp|VeryThinSpace|MediumSpace|Tab|NewLine|quot|QUOT|apos|lt|LT|gt|GT|grave|DiacriticalGrave|laquo|raquo);)/gu;
const TEXT_ATTRIBUTE = /^(?:title|alt|placeholder|aria-label|aria-description|aria-placeholder)$/iu;
const MARKUP_FILE = /\.(?:html?|svg)$/iu;

/** Hide the owner only at the approved alias, leaving any other owner references for the text rule. */
const maskAlias = (value: string, prose: boolean): string => {
  const token = prose
    ? value.replace(/^(?:URL:|[([{*]+)|[*)\]},;:!?…—]+$|(?<![./])\.$/gu, '')
    : value.trim();
  // A scheme-less mention is valid in prose. In an attribute that spelling resolves to the local site.
  const absolute = prose && token.startsWith('github.com/') ? `https://${token}` : token;
  if (!absolute.startsWith(`${GITHUB_OWNER}${MARKDOWN_ALIAS}`)) return value;
  try {
    const address = decodeEntities(absolute);
    const parsed = new URL(address);
    const [rawRepo = ''] = address.slice(GITHUB_OWNER.length).split(/[/?#]/u);
    const [, owner, resolvedRepo] = parsed.pathname.split('/');
    const name = decodeURIComponent(rawRepo);
    if (
      parsed.hostname === 'github.com' &&
      !parsed.pathname.includes('&') &&
      owner === 'apolenkov' &&
      resolvedRepo === rawRepo &&
      (name === MARKDOWN_ALIAS || name === `${MARKDOWN_ALIAS}.git`)
    )
      return value.replace(`/apolenkov/${MARKDOWN_ALIAS}`, `/${MARKDOWN_ALIAS}`);
  } catch {
    // A malformed URL or path segment gets no exception from the owner rule.
  }
  return value;
};

const maskProse = (text: string, markup: boolean): string => {
  // Normalize only token boundaries. URL contents still go through maskAlias as written.
  const prose = markup
    ? text.replace(HTML_PROSE_REFERENCE, (reference: string, dec?: string, hex?: string) => {
        if (dec === undefined && hex === undefined) return ' ';
        const codePoint = Number.parseInt(dec ?? hex!, dec === undefined ? 16 : 10);
        return codePoint <= 0x10ffff && PROSE_SEPARATOR.test(String.fromCodePoint(codePoint))
          ? ' '
          : reference;
      })
    : text;
  // Separate Markdown labels from destinations before validating each URL.
  return prose.replaceAll('](', ' ').replace(PROSE_TOKEN, (token) => maskAlias(token, true));
};

const maskPublicAlias = (text: string, markup: boolean): string =>
  !markup
    ? maskProse(text, false)
    : text.replace(TAG_OR_TEXT, (part: string, tag?: string): string =>
        tag === undefined
          ? maskProse(part, true)
          : part.replace(
              ATTRIBUTE,
              (attribute: string, key: string, double?: string, single?: string, bare?: string) => {
                const value = double ?? single ?? bare ?? '';
                const masked = TEXT_ATTRIBUTE.test(key)
                  ? maskProse(value, true)
                  : maskAlias(value, false);
                return attribute.replace(value, () => masked);
              },
            ),
      );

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
    for (const pattern of FORBIDDEN_TEXT) {
      const checked =
        pattern === OWNER_ROUTE && text.includes(MARKDOWN_ALIAS)
          ? maskPublicAlias(text, MARKUP_FILE.test(name))
          : text;
      if (pattern.test(checked)) problems.push(`${name}: ${pattern}`);
    }
    if (hasInternalName(text, fingerprints)) problems.push(`${name}: internal name`);
  }
  return problems;
};
