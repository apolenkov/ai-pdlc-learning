#!/usr/bin/env node
// Единый источник общих файлов роликов: video/_shared → video/<ролик>/film.
//   node video/_shared/sync.mjs          материализует недостающие и устаревшие копии
//   node video/_shared/sync.mjs --check  только сверяет (код 1 при расхождении имеющихся копий)
// Копии в Git не хранятся: их список закрыт в .gitignore, источник — этот каталог. Так же, как
// kit.js собирает build-kit.mjs, а не хранит общий файл в каждом ролике.
// Состав ролика задан манифестом film-files.json: у роликов разные наборы инструментов и kit.
// Словари и набор скетчей заданы манифестами terms-films.json и sketch-sets.json.
// Что подготовка разложила сама, она помнит в .cache/video-shared.json и только это удаляет.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const video = resolve(here, "..");
/** Корни для тестов: fixture подменяет их временным каталогом. */
export const ROOT = { shared: here, video };

// Исключения — варианты, которые нельзя заменить без пересборки опубликованного ролика.
// Они остаются в ролике и не входят в согласованный набор проверки дублей.
export const EXCEPT = {
  "tools/build-index.mjs": [
    "block-0a",
    "block-p4",
    "block-r2",
    "et-film-long",
    "intent-overview",
    "landing-before-after",
    "landing-enabling",
    "landing-hero",
    "landing-hero-v3",
    "landing-overview",
    "landing-overview-long2",
    "landing-overview-sections",
    "landing-route",
    "landing-team-long",
    "pdlc-guide-short",
  ],
  "tools/build-map.mjs": ["block-0", "block-0a"],
  "tools/build-poster.mjs": ["block-0a", "landing-overview"],
  "tools/make-vtt.mjs": [
    "et-film-long",
    "landing-hero-v3",
    "landing-overview-long2",
    "landing-overview-sections",
    "landing-route",
    "landing-team-long",
    "pdlc-guide-short",
  ],
  "tools/scene.mjs": ["block-0a", "landing-overview-long2", "landing-overview-sections", "landing-route"],
  "tools/snap.mjs": ["landing-team-long"],
  "tools/synth-alignment.mjs": ["block-i1"],
  "tools/test-build.mjs": ["block-map"],
  "tools/test-kit.mjs": ["block-0a"],
  "tools/test-sketch.mjs": ["block-0", "block-0a"],
  // Лежит в корне film/, а не в tools/: путь ролика — video/<ролик>/film/mix-v35.ts.
  "mix-v35.ts": ["et-film-long", "landing-overview-long2"],
  "kit/components.css": [
    "et-film-long",
    "landing-enabling",
    "landing-overview-long2",
    "landing-overview-sections",
    "landing-route",
    "landing-team-long",
    "pdlc-guide-long",
    "pdlc-guide-short",
  ],
  "kit/people.js": ["intent-overview", "landing-route"],
};
// Общие инструменты производства звука запускаются из корня репозитория, копий в роликах нет.
// Исключение — варианты mix-v35.ts у et-film-long и landing-overview-long2: они лежат в film/ и в EXCEPT.
export const CROSS_FILM =
  /^tools\/(?:sfx-.*\.ts|bed-loop\.ts|mix-v35\.ts|voice-only(?:-plan|-p6)?\.ts|duck(?:-analysis|-audio|-chart)?\.ts|duck\.py)$/u;

export const films = (root = ROOT) =>
  readdirSync(root.video)
    .filter((d) => d !== "_shared" && existsSync(`${root.video}/${d}/film`))
    .sort();
const blockFilms = (root = ROOT) => films(root).filter((d) => d.startsWith("block-"));

const manifest = (name, root = ROOT) => JSON.parse(readFileSync(resolve(root.shared, name), "utf8"));
export const sketchSets = (root = ROOT) => manifest("sketch-sets.json", root);
export const termsFilms = (root = ROOT) => manifest("terms-films.json", root);
export const filmFiles = (root = ROOT) => manifest("film-files.json", root);

const topFiles = (dir, root = ROOT) =>
  readdirSync(resolve(root.shared, dir))
    .filter((f) => !f.endsWith(".d.mts") && statSync(resolve(root.shared, dir, f)).isFile())
    .sort();
const sharedSource = (rel, root = ROOT) => resolve(root.shared, rel);

// Общие файлы, которые можно копировать в ролики; что именно получает ролик, задаёт film-files.json.
export const shared = (root = ROOT) => [
  ...topFiles("tools", root).map((f) => `tools/${f}`),
  ...topFiles("kit", root).map((f) => `kit/${f}`),
].filter((rel) => !CROSS_FILM.test(rel));

/** Полный список копий: источник → место в ролике. */
export const copies = (root = ROOT) => {
  const out = [];
  const add = (source, film, rel) => out.push({ source, target: `${root.video}/${film}/film/${rel}`, film, rel });
  const sketches = sketchSets(root);
  const terms = termsFilms(root);
  const files = filmFiles(root);
  for (const film of films(root)) {
    for (const rel of files[film] ?? []) {
      if (EXCEPT[rel]?.includes(film)) continue;
      add(sharedSource(rel, root), film, rel);
    }
    if (terms[film]) add(sharedSource(terms[film], root), film, "terms.json");
    for (const [target, source] of Object.entries(sketches[film] ?? {})) {
      add(resolve(root.shared, "sketches", source), film, `assets/sketches/${target}`);
    }
    for (const name of topFiles("assets/fonts", root)) {
      add(sharedSource(`assets/fonts/${name}`, root), film, `assets/fonts/${name}`);
    }
    add(
      sharedSource(film === "landing-pdlc" ? "assets/gsap-landing-pdlc/gsap.min.js" : "assets/gsap/gsap.min.js", root),
      film,
      "assets/gsap.min.js",
    );
    if (existsSync(resolve(root.shared, "film/hyperframes.json")))
      add(sharedSource("film/hyperframes.json", root), film, "hyperframes.json");
  }
  for (const film of blockFilms(root)) {
    for (const name of ["AGENTS.md", "CLAUDE.md"]) add(sharedSource("film/AGENTS.md", root), film, name);
  }
  return out;
};

/** Копии, которые есть на диске и отличаются от источника. */
export const drift = (root = ROOT) => {
  const out = [];
  for (const { source, target, film, rel } of copies(root)) {
    if (!existsSync(target)) continue;
    if (!readFileSync(target).equals(readFileSync(source))) out.push(`${film}: ${rel} отличается от video/_shared`);
  }
  return out;
};

/** Копии, которых ещё нет: их создаёт `npm run video:prepare`. */
export const missing = (root = ROOT) => copies(root).filter(({ target }) => !existsSync(target));

const repoRoot = (root = ROOT) => resolve(root.video, "..");

/** Учёт файлов, которые разложила подготовка: удалять она вправе только их. */
const ledgerPath = (root = ROOT) => resolve(repoRoot(root), ".cache", "video-shared.json");

const readLedger = (root = ROOT) => {
  // Нет или повреждён учёт — удалять нечего: чужие файлы важнее оставшейся копии.
  try {
    const data = JSON.parse(readFileSync(ledgerPath(root), "utf8"));
    return Array.isArray(data.files) ? data.files.filter((path) => typeof path === "string") : [];
  } catch {
    return [];
  }
};

/** Отслеживаемые Git пути: их prepare не трогает, даже если имя совпало с общим файлом. */
const trackedFiles = (root = ROOT) => {
  const cwd = repoRoot(root);
  try {
    const listing = execFileSync("git", ["-C", cwd, "ls-files", "-z", "--", "video"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return new Set(listing.split("\0").filter(Boolean));
  } catch (error) {
    const stderr = typeof error?.stderr === "string" ? error.stderr.trim() : String(error);
    throw new Error(
      `git ls-files не прочитал список отслеживаемых файлов в ${cwd}: ${stderr}. ` +
        "Без него подготовка не удаляет файлы роликов; запустите команду из Git-клона.",
      { cause: error },
    );
  }
};

/** Записать учёт: подготовленные, существующие и не отслеживаемые Git копии. */
const writeLedger = (root, all) => {
  const repo = repoRoot(root);
  const tracked = trackedFiles(root);
  const files = all
    .map(({ target }) => relative(repo, target).split(sep).join("/"))
    .filter((path) => existsSync(resolve(repo, path)) && !tracked.has(path))
    .sort();
  const file = ledgerPath(root);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ files }, null, 2)}\n`);
};

/** Копии, выпавшие из манифеста: их `prepare` удаляет, а `--check` называет расхождением. */
export const stale = (root = ROOT) => {
  const expected = new Set(copies(root).map(({ target }) => target));
  const tracked = trackedFiles(root);
  const repo = repoRoot(root);
  const out = [];
  for (const path of readLedger(root)) {
    const match = /^video\/([^/]+)\/film\/(.+)$/u.exec(path);
    if (!match) continue;
    const [, film, rel] = match;
    const target = resolve(repo, path);
    if (expected.has(target) || !existsSync(target) || tracked.has(path)) continue;
    out.push({ film, rel, target });
  }
  return out;
};

/** Записать недостающие и устаревшие копии и убрать выпавшие из манифеста. */
export const prepare = (root = ROOT) => {
  const all = copies(root);
  const found = new Set(drift(root));
  // Сверка с Git до первой записи: вне клона команда отказывает, ничего не удаляя.
  const gone = stale(root);
  let written = 0;
  for (const copy of all) {
    if (existsSync(copy.target) && !found.has(`${copy.film}: ${copy.rel} отличается от video/_shared`)) continue;
    mkdirSync(dirname(copy.target), { recursive: true });
    copyFileSync(copy.source, copy.target);
    written++;
  }
  let removed = 0;
  for (const { target } of gone) {
    unlinkSync(target);
    removed++;
  }
  writeLedger(root, all);
  return { written, removed, total: all.length, drift: drift(root) };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const found = drift();
    const absent = missing();
    const gone = stale();
    if (process.argv.includes("--check")) {
      for (const line of found) console.error(line);
      for (const { film, rel } of gone) console.error(`${film}: ${rel} устарел (нет в манифесте); npm run video:prepare`);
      if (absent.length) console.error(`не подготовлено: ${absent.length} файл(ов); npm run video:prepare`);
      const bad = found.length > 0 || gone.length > 0;
      console.log(bad ? "копии расходятся с video/_shared" : `копии совпадают с video/_shared (${copies().length})`);
      process.exit(bad ? 1 : 0);
    }
    const { written, removed } = prepare();
    const left = drift();
    if (left.length) {
      for (const line of left) console.error(line);
      console.error("после подготовки копии всё ещё расходятся с video/_shared.");
      process.exit(1);
    }
    const cleaned = removed ? `, убрано устаревших ${removed}` : "";
    console.log(`подготовлено ${written} файл(ов)${cleaned}; совпадает ${copies().length}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
