import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import test from 'node:test';

import { MAP_END, MAP_START } from './course-map.ts';
import {
  PAGE_SOURCE,
  PART_MARKER,
  partsDirectory,
  readPageSource,
  readPageSourceSync,
  SIZE_LIMIT,
} from './page-parts.ts';

const ROOT = resolve(import.meta.dirname, '..');
const SOURCE = resolve(ROOT, PAGE_SOURCE);
const posix = (path: string): string => relative(ROOT, path).split(sep).join('/');

const sourceFiles = async (): Promise<string[]> =>
  (await readdir(SOURCE, { recursive: true })).map((name) => resolve(SOURCE, name));
/** Pages whose shell has at least one page-part marker. */
const splitPages = async (): Promise<string[]> => {
  const pages: string[] = [];
  for (const file of await sourceFiles())
    if (
      file.endsWith('.html') &&
      new RegExp(PART_MARKER.source, 'u').test(await readFile(file, 'utf8'))
    )
      pages.push(file);
  return pages;
};

await test('every HTML source and every page part stays within the agent-size-guard limit', async () => {
  const over: string[] = [];
  const checked: string[] = [];
  const pages = await splitPages();
  for (const file of await sourceFiles()) {
    const inParts = pages.some((page) => file.startsWith(partsDirectory(page) + sep));
    // Every file in a parts directory counts; outside them only HTML sources do.
    if (!inParts && !file.endsWith('.html')) continue;
    const bytes = await readFile(file).catch(() => undefined);
    if (!bytes) continue; // a directory
    checked.push(posix(file));
    if (bytes.length > SIZE_LIMIT) over.push(`${posix(file)}: ${bytes.length} bytes`);
  }
  assert.ok(checked.length > 40, `${checked.length} files`);
  assert.deepEqual(over, []);
});

await test('the large course pages are a shell plus parts and come back whole', async () => {
  const split = (await splitPages()).map(posix).sort();
  assert.deepEqual(split, [
    'docs/pages/sdlc-development/analytics-process-sdd.html',
    'docs/pages/sdlc-development/corporate-resources.html',
    'docs/pages/sdlc-development/glossary.html',
    'docs/pages/sdlc-development/guides/index.html',
    'docs/pages/sdlc-development/intent-maturity-map.html',
    'docs/pages/sdlc-development/roles.html',
  ]);
  for (const page of split) {
    const whole = await readPageSource(page);
    assert.equal(readPageSourceSync(page), whole, page);
    assert.doesNotMatch(whole, /<!-- page-part: /u, page);
    assert.ok(whole.length > (await readFile(resolve(ROOT, page), 'utf8')).length, page);
  }
  // The analysis map is a generated part, spliced like the intent map.
  const index = await readPageSource('guides/index.html');
  assert.match(index, /<!-- course-map:start -->\n<section class="course-map" id="course-map"/u);
});

await test('no script reads the shell of a split page past the common reader', async () => {
  const shells = (await splitPages()).map((page) => relative(SOURCE, page).split(sep).join('/'));
  const scripts = (await readdir(resolve(ROOT, 'scripts'), { recursive: true })).filter(
    (name) => name.endsWith('.ts') && basename(name) !== 'page-parts.ts',
  );
  const direct: string[] = [];
  for (const name of scripts) {
    const text = await readFile(resolve(ROOT, 'scripts', name), 'utf8');
    for (const call of text.matchAll(
      /\breadFile(?:Sync)?\(((?:[^;()]|\((?:[^;()]|\([^;()]*\))*\))*)\)/gu,
    )) {
      // join(dir, 'guides', 'index.html') names the same file as 'guides/index.html'.
      const raw = call[1]!;
      const argument = `${raw}\n${raw.replace(/['"`]\s*,\s*['"`]/gu, '/')}`;
      if (/\b(out|output|outputDir|dist|site|SITE)\b/u.test(argument)) continue;
      if (
        shells.some(
          (shell) =>
            /['"`]/u.test(argument.charAt(argument.indexOf(shell) + shell.length)) &&
            argument.includes(shell),
        )
      )
        direct.push(`scripts/${name}: ${call[0].replace(/\s+/gu, ' ')}`);
    }
  }
  assert.deepEqual(direct, []);
});

const fixture = async (t: test.TestContext, files: Record<string, string>): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'page-parts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(resolve(root, path, '..'), { recursive: true });
    await writeFile(resolve(root, path), text);
  }
  return root;
};

await test('a part replaces its marker without its one trailing LF, inside a line or as whole lines', async (t) => {
  const root = await fixture(t, {
    'p.html': '<style>\n<!-- page-part: a.css -->\n</style><b><!-- page-part: b.html --></b>\n',
    'p/a.css': 'x { y: z; }\n',
    'p/b.html': 'mid\n',
  });
  const expected = '<style>\nx { y: z; }\n</style><b>mid</b>\n';
  assert.equal(await readPageSource(resolve(root, 'p.html'), root), expected);
  assert.equal(readPageSourceSync(resolve(root, 'p.html'), root), expected);
});

await test('a page without parts is read as it is', async (t) => {
  const root = await fixture(t, { 'plain.html': '<p>one</p>\n' });
  assert.equal(await readPageSource(resolve(root, 'plain.html'), root), '<p>one</p>\n');
});

await test('a missing, repeated or unused part stops the build and names the file', async (t) => {
  const root = await fixture(t, {
    'missing.html': '<!-- page-part: gone.html -->',
    'twice.html': '<!-- page-part: a.html --><!-- page-part: a.html -->',
    'twice/a.html': 'a\n',
    'extra.html': '<!-- page-part: a.html -->',
    'extra/a.html': 'a\n',
    'extra/b.html': 'b\n',
  });
  for (const [page, message] of [
    ['missing.html', /missing\.html: part gone\.html is missing in missing\//u],
    ['twice.html', /twice\.html: part a\.html is used twice/u],
    ['extra.html', /extra\.html: no page-part marker for extra\/b\.html/u],
  ] as const) {
    await assert.rejects(readPageSource(resolve(root, page), root), message);
    assert.throws(() => readPageSourceSync(resolve(root, page), root), message);
  }
});

await test('a CRLF part loses its one trailing line break', async (t) => {
  const root = await fixture(t, {
    'p.html': '<a><!-- page-part: a.html --></a>',
    'p/a.html': 'foo\r\n',
  });
  assert.equal(await readPageSource(resolve(root, 'p.html'), root), '<a>foo</a>');
});

await test('a marker with an unsupported name or a missing course map part stops the build', async (t) => {
  const root = await fixture(t, {
    'bad.html': '<!-- page-part: схема.svg -->',
    'mapless.html': `${MAP_START}\n${MAP_END}`,
  });
  await assert.rejects(
    readPageSource(resolve(root, 'bad.html'), root),
    /bad\.html: malformed page-part marker/u,
  );
  await writeFile(resolve(root, 'tight.html'), '<!--page-part: a.html-->');
  await assert.rejects(
    readPageSource(resolve(root, 'tight.html'), root),
    /tight\.html: malformed page-part marker/u,
  );
  await assert.rejects(
    readPageSource(resolve(root, 'mapless.html'), root),
    /mapless\.html: course-map\.html is missing in mapless\//u,
  );
});

await test('a generated course map part is spliced between the map markers', async (t) => {
  const root = await fixture(t, {
    'guides/index.html': `<main>${MAP_START}\n<!-- note -->\n${MAP_END}<!-- page-part: a.html --></main>`,
    'guides/index/a.html': '<p>a</p>\n',
    'guides/index/course-map.html': `${MAP_START}\n<section>map</section>\n${MAP_END}`,
  });
  assert.equal(
    await readPageSource(resolve(root, 'guides/index.html'), root),
    `<main>${MAP_START}\n<section>map</section>\n${MAP_END}<p>a</p></main>`,
  );
});
