import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const CATALOGS = 'scripts/i18n/catalogs';
const englishTargets = (): Array<[string, string]> =>
  readdirSync(CATALOGS)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      const catalog: unknown = JSON.parse(readFileSync(`${CATALOGS}/${name}`, 'utf8'));
      assert.ok(catalog && typeof catalog === 'object' && !Array.isArray(catalog));
      return Object.entries(catalog).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      );
    });

await test('English copy names the connection check and the resources page the same way', () => {
  const pairs = englishTargets();
  const checkPairs = pairs.filter(([source]) => source.includes('подключение работает'));
  assert.ok(checkPairs.length > 0);
  for (const [source, target] of checkPairs)
    assert.match(target, /connection works/u, `check phrase differs in: ${source}`);
  for (const [source, target] of pairs.filter(([source]) =>
    source.includes('Корпоративных ресурс'),
  ))
    assert.match(target, /Company Resources/u, `resources page name differs in: ${source}`);
  assert.deepEqual(
    pairs.filter(([, target]) => /Corporate resources/iu.test(target)).map(([source]) => source),
    [],
  );
});

await test('the English block-r2 chapter for the source data is "Input", not "Sign in"', () => {
  const chapters: unknown = JSON.parse(
    readFileSync('video/block-r2/block-r2.chapters.en.json', 'utf8'),
  );
  assert.ok(Array.isArray(chapters));
  const list = chapters.map((chapter: unknown) => {
    assert.ok(chapter && typeof chapter === 'object');
    const start: unknown = Reflect.get(chapter, 'start');
    const title: unknown = Reflect.get(chapter, 'title');
    const name: unknown = Reflect.get(chapter, 'chapter');
    return { start, title: String(title), chapter: typeof name === 'string' ? name : undefined };
  });
  const input = list.find((chapter) => chapter.start === 66.4);
  assert.equal(input?.title, 'Input');
  assert.ok(list.every((chapter) => !/Sign in/u.test(chapter.title + (chapter.chapter ?? ''))));
});

await test('English copy writes the step 6 branches with Latin letters', () => {
  assert.deepEqual(
    englishTargets()
      .filter(([, target]) => /6[\u0430\u0431]/u.test(target))
      .map(([source]) => source),
    [],
  );
});
