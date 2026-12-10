import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { prepare, ROOT, stale } from '../video/_shared/sync.mjs';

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

await test('prepare сохраняет локальную правку отслеживаемого скетча после смены регистра', () => {
  withSyncFixture((root) => {
    prepare(root);
    const film = join(root.video, 'alpha/film');
    const oldName = join(film, 'assets/sketches/one.svg');
    const newName = join(film, 'assets/sketches/One.svg');
    renameSync(oldName, newName);
    execFileSync('git', ['add', '--', 'assets/sketches/One.svg'], { cwd: film });
    const edit = '<svg><title>local edit</title></svg>';
    writeFileSync(newName, edit);
    writeFileSync(join(root.shared, 'sketch-sets.json'), '{}');

    prepare(root);
    assert.equal(readFileSync(newName, 'utf8'), edit);
    assert.deepEqual(stale(root), []);
  });
});

await test('сборка исключает скетч после очистки .cache и правки манифеста', () => {
  withSyncFixture((root) => {
    const film = join(root.video, 'alpha/film');
    const builder = 'tools/build-sketches.mjs';
    cpSync(join(ROOT.shared, builder), join(root.shared, builder));
    writeFileSync(
      join(root.shared, 'film-files.json'),
      JSON.stringify({ alpha: [builder, 'kit/tokens.css'] }),
    );
    const build = () => {
      execFileSync(process.execPath, [builder], { cwd: film });
      return readFileSync(join(film, 'kit/sketches.js'), 'utf8');
    };
    prepare(root);
    assert.match(build(), /"one":/u);
    mkdirSync(join(root.video, '..', '.cache'), { recursive: true });
    rmSync(join(root.video, '..', '.cache'), { recursive: true, force: true });
    writeFileSync(join(root.shared, 'sketch-sets.json'), '{}');
    assert.deepEqual(
      stale(root).map(({ rel }) => rel),
      ['assets/sketches/one.svg'],
    );
    assert.equal(prepare(root).removed, 1);
    assert.doesNotMatch(build(), /"one":/u);
  });
});

await test('после обновления со старой версии сборщик пропускает копию без учёта', () => {
  withSyncFixture((root) => {
    const film = join(root.video, 'alpha/film');
    const dir = join(film, 'assets/sketches');
    mkdirSync(dir, { recursive: true });
    cpSync(join(root.shared, 'sketches/one.svg'), join(dir, 'one.svg'));
    const cwd = dirname(root.video);
    execFileSync('git', ['add', 'video/_shared/sketches/one.svg'], { cwd });
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        'commit',
        '-qm',
        'test(course): seed shared sketch',
      ],
      { cwd },
    );
    writeFileSync(join(root.shared, 'sketches/one.svg'), '<svg>next revision</svg>');
    cpSync(join(root.shared, 'sketches/one.svg'), join(dir, 'alias.svg'));
    writeFileSync(
      join(root.shared, 'sketch-sets.json'),
      JSON.stringify({ alpha: { 'alias.svg': 'one.svg' } }),
    );
    writeFileSync(join(dir, 'local.svg'), '<svg>local</svg>');
    execFileSync('git', ['add', '--', 'assets/sketches/local.svg'], { cwd: film });
    const builder = 'tools/build-sketches.mjs';
    cpSync(join(ROOT.shared, builder), join(root.shared, builder));
    writeFileSync(
      join(root.shared, 'film-files.json'),
      JSON.stringify({ alpha: [builder, 'kit/tokens.css'] }),
    );
    prepare(root);

    assert.ok(existsSync(join(dir, 'one.svg')));
    writeFileSync(join(dir, 'draft.svg'), '<svg>draft</svg>');
    execFileSync(process.execPath, [builder], { cwd: film });
    assert.match(readFileSync(join(film, 'kit/sketches.js'), 'utf8'), /"alias":/u);
    writeFileSync(join(root.shared, 'sketch-sets.json'), '{}');
    prepare(root);
    execFileSync(process.execPath, [builder], { cwd: film });
    const bundle = readFileSync(join(film, 'kit/sketches.js'), 'utf8');
    assert.doesNotMatch(bundle, /"(?:one|alias)":/u);
    assert.ok(existsSync(join(dir, 'alias.svg')));
    assert.match(bundle, /"draft": "<svg>draft<\/svg>"/u);
    assert.match(bundle, /"local": "<svg>local<\/svg>"/u);
    prepare(root);
    renameSync(join(root.video, '..', '.git'), join(root.video, '..', 'detached-index'));
    execFileSync(process.execPath, [builder], { cwd: film });
    assert.equal(readFileSync(join(film, 'kit/sketches.js'), 'utf8'), bundle);
    writeFileSync(join(dir, 'one.svg'), '<svg>edit</svg>');
    execFileSync(process.execPath, [builder], { cwd: film });
    assert.match(readFileSync(join(film, 'kit/sketches.js'), 'utf8'), /"one": "<svg>edit<\/svg>"/u);
    writeFileSync(join(root.video, '.prepared-files.json'), '{');
    const rebuilt = spawnSync(process.execPath, [builder], { cwd: film, encoding: 'utf8' });
    assert.equal(rebuilt.status, 1, rebuilt.stderr);
    assert.match(rebuilt.stderr, /video:prepare/u);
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
