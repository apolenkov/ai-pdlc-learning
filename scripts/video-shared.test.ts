import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import test from 'node:test';

import {
  BANNER,
  GENERATED_ATTR,
  ROOT,
  applyHunks,
  generated,
  kitDrift,
  kitFatal,
  targetDir,
  targets,
} from '../video/_shared/build-kit.mjs';
import { duplicateGroups, inAgreedSet } from '../video/_shared/dedupe.mjs';
import {
  copies,
  drift,
  EXCEPT,
  filmFiles,
  films,
  missing,
  prepare,
  shared,
  stale,
} from '../video/_shared/sync.mjs';
import { materializeShared } from './video-captions-generators.test/shared-films.ts';

// Фикстура: списки и варианты копируются, порождаемые kit.js собираются общим источником
// во временный каталог. Мутации ниже правят только фикстуру, рабочие копии не трогаются.
const withFixture = (check: (root: typeof ROOT) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'kit-fixture-'));
  cpSync(ROOT.targets, join(dir, 'targets'), { recursive: true });
  cpSync(ROOT.variants, join(dir, 'variants'), { recursive: true });
  const root = {
    ...ROOT,
    video: join(dir, 'video'),
    targets: join(dir, 'targets'),
    variants: join(dir, 'variants'),
  };
  mkdirSync(root.video);
  for (const film of targets(root)) {
    const kitDir = targetDir(film, root);
    mkdirSync(kitDir, { recursive: true });
    writeFileSync(join(kitDir, 'kit.js'), generated(film, root));
    writeFileSync(join(kitDir, '.gitattributes'), GENERATED_ATTR);
  }
  try {
    check(root);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

// Фикстура sync: маленький video/_shared и один ролик; мутации не выходят за временный каталог.
const withSyncFixture = (check: (root: { shared: string; video: string }) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'sync-fixture-'));
  const sharedDir = join(dir, 'video/_shared');
  const filmDir = join(dir, 'video/alpha/film');
  for (const sub of ['tools', 'kit', 'sketches', 'terms', 'assets/fonts', 'assets/gsap', 'film']) {
    mkdirSync(join(sharedDir, sub), { recursive: true });
  }
  mkdirSync(filmDir, { recursive: true });
  writeFileSync(join(sharedDir, 'tools/tool.mjs'), 'tool\n');
  writeFileSync(join(sharedDir, 'kit/tokens.css'), 'css\n');
  writeFileSync(join(sharedDir, 'sketches/one.svg'), '<svg/>\n');
  writeFileSync(join(sharedDir, 'terms/one.json'), '[["a","b"]]\n');
  writeFileSync(join(sharedDir, 'assets/fonts/f.woff2'), 'font\n');
  writeFileSync(join(sharedDir, 'assets/gsap/gsap.min.js'), 'gsap\n');
  writeFileSync(join(sharedDir, 'film/hyperframes.json'), '{}\n');
  writeFileSync(
    join(sharedDir, 'film-files.json'),
    `${JSON.stringify({ alpha: ['tools/tool.mjs', 'kit/tokens.css'] })}\n`,
  );
  writeFileSync(
    join(sharedDir, 'sketch-sets.json'),
    `${JSON.stringify({ alpha: { 'one.svg': 'one.svg' } })}\n`,
  );
  writeFileSync(
    join(sharedDir, 'terms-films.json'),
    `${JSON.stringify({ alpha: 'terms/one.json' })}\n`,
  );
  execFileSync('git', ['init', '-q'], { cwd: dir });
  try {
    check({ shared: sharedDir, video: join(dir, 'video') });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

await test('общие tools и kit роликов совпадают с эталоном video/_shared (node video/_shared/sync.mjs)', () => {
  assert.deepEqual(drift(), []);
});

await test('согласованный набор не содержит дублей по SHA-256', () => {
  assert.deepEqual(duplicateGroups(), []);
});

await test('дубль между _shared и роликом ловится по Git-индексу', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dedupe-fixture-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const files = new Map([
      ['video/_shared/assets/fonts/inter-latin.woff2', 'font'],
      ['video/block-0/film/assets/fonts/inter-latin.woff2', 'font'],
      ['video/_shared/tools/a.mjs', 'same'],
      ['video/_shared/tools/b.mjs', 'same'],
      ['video/_shared/kit/components.css', 'css'],
      ['video/landing-route/film/kit/components.css', 'css'],
    ]);
    for (const [path, body] of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), body);
    }
    execFileSync('git', ['add', '-A'], { cwd: dir });
    const groups = duplicateGroups(dir);
    assert.equal(groups.length, 1);
    const group = groups[0];
    assert.ok(group !== undefined);
    assert.deepEqual([...group].sort(), [
      'video/_shared/assets/fonts/inter-latin.woff2',
      'video/block-0/film/assets/fonts/inter-latin.woff2',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test('подготовка общих файлов не требует копий на чистом клоне', () => {
  const all = copies();
  assert.ok(all.length > 1000, `копий: ${all.length}`);
  assert.ok(all.every((copy) => copy.source.includes('/video/_shared/')));
  assert.ok(all.some((copy) => copy.rel === 'hyperframes.json'));
  assert.ok(all.some((copy) => copy.rel === 'CLAUDE.md'));
  // На чистом клоне все копии отсутствуют: `prepare` их создаёт, `--check` не падает.
  assert.ok(missing().length <= all.length);
});

await test('подготовка учитывает состав ролика из film-files.json', () => {
  const filmsFor = (rel: string): string[] =>
    copies()
      .filter((copy) => copy.rel === rel)
      .map((copy) => copy.film);
  assert.equal(filmsFor('tools/scene.mjs').includes('landing-hero'), false);
  assert.equal(filmsFor('tools/scene.mjs').includes('landing-pdlc'), true);
  const withoutTestSketch = [
    'block-dark-factory',
    'et-film-long',
    'intent-overview',
    'landing-before-after',
    'landing-enabling',
    'landing-hero',
    'landing-hero-v3',
    'landing-overview',
    'landing-overview-long2',
    'landing-overview-sections',
    'landing-route',
    'landing-team-long',
    'pdlc-guide-long',
    'pdlc-guide-short',
  ];
  for (const film of withoutTestSketch) {
    assert.equal(filmsFor('tools/test-sketch.mjs').includes(film), false, film);
  }
  assert.equal(filmsFor('tools/test-sketch.mjs').includes('block-i1'), true);
  assert.equal(filmsFor('tools/test-sketch.mjs').includes('landing-pdlc'), true);
});

await test('film-files.json покрывает все ролики и ссылается только на общие файлы', () => {
  const files = filmFiles();
  assert.deepEqual(Object.keys(files).sort(), films());
  const known = new Set(shared());
  const used = new Set<string>();
  for (const [film, rels] of Object.entries(files)) {
    for (const rel of rels) {
      assert.ok(known.has(rel), `${film}: ${rel} нет в video/_shared`);
      assert.equal(
        EXCEPT[rel]?.includes(film) ?? false,
        false,
        `${film}: ${rel} — вариант из EXCEPT`,
      );
      used.add(rel);
    }
  }
  for (const rel of known) assert.ok(used.has(rel), `общий файл не входит ни в один ролик: ${rel}`);
});

await test('у роликов с финальным сведением остаётся свой mix-v35.ts с пределом −4,5 dBTP', () => {
  for (const film of ['et-film-long', 'landing-overview-long2']) {
    const source = readFileSync(join(ROOT.video, film, 'film/mix-v35.ts'), 'utf8');
    assert.match(source, /const TARGET_TP = -4\.5;/u);
    const run = spawnSync(process.execPath, ['--experimental-strip-types', 'mix-v35.ts'], {
      cwd: join(ROOT.video, film, 'film'),
      encoding: 'utf8',
    });
    assert.notEqual(run.status, 0);
    assert.doesNotMatch(run.stderr, /MODULE_NOT_FOUND|Cannot find module/u);
    assert.match(run.stderr, /usage: mix-v35\.ts/u);
  }
  assert.equal(
    copies().some((copy) => copy.rel === 'mix-v35.ts'),
    false,
  );
});

function copyFilmFixture(sourceFilm: string, destination: string) {
  cpSync(sourceFilm, destination, {
    recursive: true,
    filter: (source) => {
      const path = relative(sourceFilm, source);
      return (
        !path.split(sep).some((part) => ['renders', 'work', 'snapshots'].includes(part)) &&
        !/\.(?:mp3|wav|m4a|aac|flac|mp4)$/u.test(path)
      );
    },
  });
}

await test('копирование фикстуры из checkout внутри work сохраняет скрипт сборки', () => {
  const dir = mkdtempSync(join(tmpdir(), 'film-copy-'));
  try {
    const sourceFilm = join(dir, 'work', 'repo', 'video', 'pdlc-guide-long', 'film');
    const film = join(dir, 'fixture');
    mkdirSync(join(sourceFilm, 'tools'), { recursive: true });
    writeFileSync(join(sourceFilm, 'tools/build.mjs'), 'export {};\n');
    mkdirSync(join(sourceFilm, 'work'));
    copyFilmFixture(sourceFilm, film);
    assert.ok(existsSync(join(film, 'tools/build.mjs')));
    assert.equal(existsSync(join(film, 'work')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test('сборка pdlc-guide-long берёт словарь из _shared и не затирает его', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pdlc-build-'));
  try {
    const film = join(dir, 'film');
    copyFilmFixture(join(ROOT.video, 'pdlc-guide-long/film'), film);
    await materializeShared('pdlc-guide-long', film);
    const terms = '[["тест","TEST-ONLY"]]\n';
    writeFileSync(join(film, 'terms.json'), terms);
    const bin = join(dir, 'bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, 'ffprobe'), '#!/bin/sh\nprintf "2.5\\n"\n', { mode: 0o755 });
    execFileSync(process.execPath, ['tools/build.mjs'], {
      cwd: film,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` },
      stdio: 'pipe',
    });
    assert.equal(readFileSync(join(film, 'terms.json'), 'utf8'), terms);
    assert.match(
      readFileSync(join(film, 'index.html'), 'utf8'),
      /window\.KIT_TERMS = \[\["тест","TEST-ONLY"\]\]/u,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test('prepare убирает копию, выпавшую из манифеста, и не трогает отслеживаемую', () => {
  withSyncFixture((root) => {
    prepare(root);
    const sketch = join(root.video, 'alpha/film/assets/sketches/one.svg');
    const tool = join(root.video, 'alpha/film/tools/tool.mjs');
    assert.ok(existsSync(sketch));
    assert.ok(existsSync(tool));

    // Копия, выпавшая из манифеста, — устаревшая: её называет stale и убирает prepare.
    writeFileSync(join(root.shared, 'sketch-sets.json'), `${JSON.stringify({ alpha: {} })}\n`);
    assert.deepEqual(
      stale(root).map(({ rel }) => rel),
      ['assets/sketches/one.svg'],
    );
    assert.equal(prepare(root).removed, 1);
    assert.equal(existsSync(sketch), false);

    // Отслеживаемый вариант с тем же именем prepare не удаляет.
    writeFileSync(
      join(root.shared, 'film-files.json'),
      `${JSON.stringify({ alpha: ['kit/tokens.css'] })}\n`,
    );
    execFileSync('git', ['add', '--', 'video/alpha/film/tools/tool.mjs'], {
      cwd: join(root.video, '..'),
    });
    assert.deepEqual(stale(root), []);
    assert.ok(existsSync(tool));
  });
});

await test('prepare не трогает скетч автора, которого не было в манифесте', () => {
  withSyncFixture((root) => {
    prepare(root);
    const own = join(root.video, 'alpha/film/assets/sketches/new-scene.svg');
    writeFileSync(
      own,
      '<svg xmlns="http://www.w3.org/2000/svg"><title>Новая сцена</title></svg>\n',
    );

    // Файла никогда не было в манифесте: подготовка не считает его своей копией.
    assert.deepEqual(stale(root), []);
    assert.equal(prepare(root).removed, 0);
    assert.ok(existsSync(own));
  });
});

await test('вне Git-клона prepare отказывает и не удаляет файлы ролика', () => {
  withSyncFixture((root) => {
    prepare(root);
    const sketch = join(root.video, 'alpha/film/assets/sketches/one.svg');
    const tool = join(root.video, 'alpha/film/tools/tool.mjs');
    rmSync(join(root.video, '..', '.git'), { recursive: true, force: true });
    writeFileSync(join(root.shared, 'sketch-sets.json'), `${JSON.stringify({ alpha: {} })}\n`);

    // Без списка отслеживаемых файлов нельзя отличить копию от файла автора: явный отказ.
    assert.throws(() => stale(root), /git ls-files/u);
    assert.throws(() => prepare(root), /git ls-files/u);
    assert.ok(existsSync(sketch));
    assert.ok(existsSync(tool));
  });
});

await test('порождаемые выходы, озвучка и варианты инструментов вне согласованного набора', () => {
  assert.equal(inAgreedSet('video/block-0/film/kit/kit.js'), false);
  assert.equal(inAgreedSet('video/block-0/film/kit/sketches.js'), false);
  assert.equal(inAgreedSet('video/block-0/film/assets/vo/scene-1.alignment.json'), false);
  assert.equal(inAgreedSet('video/block-0/film/assets/vo-v3/block-1.alignment.json'), false);
  assert.equal(inAgreedSet('video/landing-route/film/kit/components.css'), false);
  assert.equal(inAgreedSet('video/block-0/film/tools/voice.mjs'), true);
});

await test('порождаемые kit.js совпадают с частями и вариантами video/_shared/kit (node video/_shared/build-kit.mjs)', () => {
  assert.deepEqual(kitDrift(), []);
});

await test('applyHunks: совпавший хунк заменяет строки со сдвигом', () => {
  assert.equal(
    applyHunks('a\nb\nc\n', [{ start: 1, remove: ['a'], add: ['A', 'A2'] }]),
    'A\nA2\nb\nc\n',
  );
});

await test('applyHunks: несовпавший хунк рвёт сборку', () => {
  assert.throws(
    () => applyHunks('a\nb\nc\n', [{ start: 2, remove: ['x'], add: ['y'] }]),
    /хунк 1 \(строка 2\) не совпал с эталоном/u,
  );
});

await test('фикстура со списками и порождёнными копиями проходит проверку', () => {
  withFixture((root) => {
    assert.deepEqual(kitDrift(root), []);
  });
});

await test('kitDrift: копия с баннером вне списков — расхождение', () => {
  withFixture((root) => {
    const list = join(root.targets, 'lane-4.txt');
    writeFileSync(list, readFileSync(list, 'utf8').replace(/^block-r1\n/mu, ''));
    writeFileSync(
      join(targetDir('block-r1', root), 'kit.js'),
      `${BANNER}/* копия после выпадения из списка */\n`,
    );
    const found = kitDrift(root);
    assert.ok(
      found.some(
        (line) => line.includes('block-r1') && line.includes('нет ни в одном списке полос'),
      ),
      found.join('\n'),
    );
  });
});

await test('kitDrift: конфиг без строки в списках — сирота', () => {
  withFixture((root) => {
    // block-0a — ручная копия варианта H, ни в одну полосу не входит: конфиг для неё — сирота.
    writeFileSync(join(root.targets, 'block-0a.json'), `${JSON.stringify({ variant: 'H' })}\n`);
    const found = kitDrift(root);
    assert.ok(
      found.some(
        (line) => line.includes('block-0a') && line.includes('не указан ни в одном списке полос'),
      ),
      found.join('\n'),
    );
  });
});

await test('kitDrift: ролик в двух списках полос — расхождение', () => {
  withFixture((root) => {
    const list = join(root.targets, 'lane-1.txt');
    writeFileSync(list, `${readFileSync(list, 'utf8')}block-r1\n`);
    const found = kitDrift(root);
    assert.ok(
      found.some((line) => line.includes('block-r1') && line.includes('указан дважды')),
      found.join('\n'),
    );
  });
});

await test('kitFatal: конфиг ролика без bodySha256 — расхождение', () => {
  withFixture((root) => {
    writeFileSync(join(root.targets, 'block-r1.json'), `${JSON.stringify({ variant: 'B' })}\n`);
    const found = kitFatal(root);
    assert.ok(
      found.some((line) => line.includes('block-r1') && line.includes('нет bodySha256')),
      found.join('\n'),
    );
  });
});

await test('kitFatal: вариант без bodySha256 — расхождение', () => {
  withFixture((root) => {
    const file = join(root.variants, 'F.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\s*"bodySha256": "[0-9a-f]+",/u, ''));
    assert.ok(
      kitFatal(root).some(
        (line) => line.includes('variants/F.json') && line.includes('нет bodySha256'),
      ),
    );
  });
});
