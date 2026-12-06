import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import test from 'node:test';

import { extractMarkdownArtifactIdentifiers } from './bilingual-literals.ts';
import { markdownTargets } from './markdown-links.ts';

const ROOT = resolve(import.meta.dirname, '..');
const DOCS = resolve(ROOT, 'docs');

/** Problems of the links in one English file: a missing target, or a Russian file that has an English sibling. */
const linkProblems = (file: string, text: string): string[] =>
  markdownTargets(text).flatMap((target) => {
    const path = resolve(dirname(file), target);
    if (!existsSync(path)) return [`${target}: no such file`];
    const english = path.replace(/\.md$/u, '.en.md');
    return !path.endsWith('.en.md') && existsSync(english)
      ? [`${target}: use ${relative(dirname(file), english).split(sep).join('/')}`]
      : [];
  });

await test('English files in docs link to existing files and to English versions', async () => {
  const problems: string[] = [];
  for (const name of await readdir(DOCS, { recursive: true })) {
    if (!name.endsWith('.en.md')) continue;
    const file = resolve(DOCS, name);
    for (const problem of linkProblems(file, await readFile(file, 'utf8')))
      problems.push(`${relative(ROOT, file).split(sep).join('/')} -> ${problem}`);
  }
  assert.deepEqual(problems, []);
});

await test('an English file name counts as the file it translates', () => {
  const russian = 'Смотрите [ответы](../credit/request-and-answers.md) и request-and-answers.md.';
  const english =
    'See [answers](../credit/request-and-answers.en.md) and request-and-answers.en.md.';
  assert.deepEqual(
    extractMarkdownArtifactIdentifiers(english).sort(),
    extractMarkdownArtifactIdentifiers(russian).sort(),
  );
  assert.notDeepEqual(
    extractMarkdownArtifactIdentifiers(english.replaceAll('request-and-answers', 'answers')).sort(),
    extractMarkdownArtifactIdentifiers(russian).sort(),
  );
});
