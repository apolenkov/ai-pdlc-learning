import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import test from 'node:test';
import {
  assertPreservation,
  chaptersOf,
  cuesOf,
  titleOf,
} from './video-caption-preservation-helpers.ts';

const exec = promisify(execFile);

await test('negative fixtures reject broken terms, filenames, branches and numbers', () => {
  assert.throws(() => assertPreservation('OpenSpec', 'Open,Spec', 'comma fixture'));
  assert.throws(() => assertPreservation('tasks.md', 'task-list.md', 'filename fixture'));
  assert.throws(() => assertPreservation('main', 'master', 'branch fixture'));
  assert.throws(() => assertPreservation('6а then 6б', '6b then 6a', 'lettered ID fixture'));
  assert.throws(() => assertPreservation('100,000', '10,000', 'number fixture'));
  assert.throws(() => assertPreservation('GitLab GitLab', 'GitLab', 'repeated token fixture'));
  assert.throws(() =>
    assertPreservation(
      'Export the text, then give the model observations.',
      'Give both to the model along with observations.',
      'both without two referents',
      { sourcePrevious: 'Export plain text.', translatedPrevious: 'Export plain text.' },
    ),
  );
  assertPreservation(
    'Дайте модели экспорт вместе с наблюдениями.',
    'Give both to the model along with the observations.',
    'both with two named referents',
    {
      sourcePrevious: 'Экспортируйте обычный текст и страницу.',
      translatedPrevious: 'Export plain text and the page.',
    },
  );
  assert.throws(() =>
    assertPreservation(
      'Export text and page; give the model observations.',
      'Give three to the model along with observations.',
      'wrong contextual count',
      { sourcePrevious: 'Export text and page.', translatedPrevious: 'Export text and page.' },
    ),
  );
  assertPreservation('шестнадцать процентов', '16%', 'equivalent percent fixture');
  assertPreservation('1,5', '1.5', 'decimal comma fixture');
  assertPreservation('девять тысяч девятьсот девяносто девять', '9,999', 'thousand fixture');
  assertPreservation('9999 и сто миллионов', '9,999 and 100 million', 'conjoined amounts fixture');
  assertPreservation('полтора месяца', '1.5 months', 'one and a half fixture');
  assertPreservation('сто и пять', 'one hundred and five', 'hundred-and fixture');
  assertPreservation('двадцать пять', 'twenty-five', 'hyphenated number fixture');
});

await test('all Russian and English cue pairs preserve numeric facts and technical identifiers', async () => {
  const files = (await exec('git', ['ls-files', '--', 'video/*/*.vtt'])).stdout
    .split('\n')
    .filter((path) => path !== '');
  const slugs = [...new Set(files.map((path) => path.split('/')[1] ?? ''))].sort();
  let pairs = 0;
  for (const slug of slugs) {
    const ruPath = `video/${slug}/${slug}.vtt`;
    const enPath = `video/${slug}/${slug}.en.vtt`;
    if (!files.includes(ruPath) || !files.includes(enPath)) continue;
    const ru = cuesOf(await readFile(ruPath, 'utf8'), ruPath);
    const en = cuesOf(await readFile(enPath, 'utf8'), enPath);
    assert.equal(en.length, ru.length, `${slug}: EN/RU cue count differs`);
    for (let index = 0; index < ru.length; index++) {
      assertPreservation(ru[index]!.text, en[index]!.text, `${slug} cue ${index + 1}`, {
        sourcePrevious: ru[index - 1]?.text,
        translatedPrevious: en[index - 1]?.text,
      });
      pairs++;
    }
  }
  assert.equal(slugs.filter((slug) => files.includes(`video/${slug}/${slug}.en.vtt`)).length, 19);
  assert.equal(pairs, 1193);
});

await test('all Russian and English chapter titles preserve numbers and technical identifiers', async () => {
  const files = (await exec('git', ['ls-files', '--', 'video/*/*.chapters.en.json'])).stdout
    .split('\n')
    .filter((path) => path !== '');
  let pairs = 0;
  for (const enPath of files) {
    const ruPath = enPath.replace(/\.chapters\.en\.json$/u, '.chapters.json');
    const ru = chaptersOf(JSON.parse(await readFile(ruPath, 'utf8')), ruPath);
    const en = chaptersOf(JSON.parse(await readFile(enPath, 'utf8')), enPath);
    assert.equal(en.length, ru.length, `${enPath}: chapter count differs`);
    for (let index = 0; index < ru.length; index++) {
      const source = ru[index]!;
      const translated = en[index]!;
      assert.equal(translated.n, source.n, `${enPath} chapter ${index + 1}: chapter ID differs`);
      const chapterLabel = `${enPath} chapter ${index + 1}`;
      assertPreservation(
        titleOf(source, `${ruPath} chapter ${index + 1}`),
        titleOf(translated, chapterLabel),
        `${chapterLabel} title`,
      );
      assertPreservation(
        typeof source.chapter === 'string' ? source.chapter : titleOf(source, chapterLabel),
        typeof translated.chapter === 'string'
          ? translated.chapter
          : titleOf(translated, chapterLabel),
        `${chapterLabel} chapter`,
      );
      pairs++;
    }
  }
  assert.equal(files.length, 19);
  assert.equal(pairs, 130);
});
