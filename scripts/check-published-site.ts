// The site as it is uploaded to Pages, players and subtitles included: it loads nothing outside itself and the
// media release, and its text keeps no build marker, other owner route or internal name.
// Usage: node --experimental-strip-types scripts/check-published-site.ts <built site directory> [source folder...]
// Source folders (the pre-push hook passes the repository) are checked for internal names in their tracked files.
import { resolve } from 'node:path';

import {
  loadInternalNameFingerprints,
  publishedTextProblems,
  sourceNameProblems,
} from './published-text.ts';
import { outsideRequests } from './site-requests.ts';

const [siteDir, ...sourceFolders] = process.argv.slice(2);
if (!siteDir)
  throw new Error('usage: check-published-site.ts <built site directory> [source folder...]');
const fingerprints = await loadInternalNameFingerprints(process.env);
if (!fingerprints)
  process.stderr.write(
    'check-published-site: WARNING: internal names were NOT checked (no fingerprint file; CORP_GUARD_STOPLIST=none)\n',
  );
const requests = await outsideRequests(resolve(siteDir));
const text = await publishedTextProblems(resolve(siteDir), fingerprints ?? undefined);
if (fingerprints && sourceFolders.length > 0)
  text.push(...(await sourceNameProblems(process.cwd(), sourceFolders, fingerprints)));
for (const line of requests) process.stderr.write(`outside request: ${line}\n`);
for (const line of text) process.stderr.write(`published text: ${line}\n`);
process.stdout.write(
  `check-published-site: ${requests.length} outside request(s), ${text.length} text problem(s) in ${siteDir}` +
    `${fingerprints ? '' : '; internal names were NOT checked'}\n`,
);
if (requests.length + text.length > 0) process.exitCode = 1;
