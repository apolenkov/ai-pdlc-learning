// What the published text of the course must not carry, checked on the built site as it is uploaded
// (players, subtitles and scripts included): build markers, other owner routes, internal names.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { relative } from 'node:path';

import { walk } from './site-requests.ts';

/* The public edition names no internal Jira project, GitLab group, request system, LLM provider or model.
   The names themselves are not published: the check compares sha256 of every word (whole, by hyphen parts,
   without trailing digits; as written and in lower case) with fingerprints kept outside Git. */
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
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
  /apolenkov(?!\.github\.io\/ai-pdlc-learning\/|\/(?:ai-pdlc-learning|ai-pdlc-learning-stage-(?:1|2|3|4-code|4-requirements)|git-markdown-intent)(?:\.git)?(?![\w-]|\.+[\w-]))/u,
  /enabling-team/u,
  /protected-maps/u,
  /encrypted-payload/u,
] as const;

/* Media and binary documents: their bytes are not text (films and pictures are checked by OCR before release). */
const BINARY = /\.(?:png|webp|jpe?g|gif|ico|docx|pdf|mp4|webm|mp3|m4a|wav|woff2?|ttf|zip|tar)$/iu;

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
