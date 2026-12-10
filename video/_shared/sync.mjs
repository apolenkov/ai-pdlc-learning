#!/usr/bin/env node
// Единый источник общих файлов роликов: video/_shared → video/<ролик>/film.
//   node video/_shared/sync.mjs          материализует недостающие и устаревшие копии
//   node video/_shared/sync.mjs --check  только сверяет (код 1 при расхождении имеющихся копий)
// Копии в Git не хранятся: их список закрыт в .gitignore, источник — этот каталог. Так же, как
// kit.js собирает build-kit.mjs, а не хранит общий файл в каждом ролике.
// Состав ролика задан манифестом film-files.json: у роликов разные наборы инструментов и kit.
// Словари и набор скетчей заданы манифестами terms-films.json и sketch-sets.json.
// Что подготовка разложила сама, она помнит в video/.prepared-files.json и только это удаляет.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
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
const ledgerPath = (root = ROOT) => resolve(root.video, ".prepared-files.json");

const readLedger = (root = ROOT) => {
  // Нет или повреждён учёт — удалять нечего: чужие файлы важнее оставшейся копии.
  try {
    const file = ledgerPath(root);
    const legacy = resolve(repoRoot(root), ".cache", "video-shared.json");
    const data = JSON.parse(readFileSync(existsSync(file) ? file : legacy, "utf8"));
    const files = Array.isArray(data.files) ? data.files.filter((path) =>
      typeof path === "string" && /^video\/[^/]+\/film\/.+/u.test(path) &&
      !path.split("/").some((part) => ["", ".", ".."].includes(part))
    ) : [];
    return { files, legacySketches: data.legacySketches };
  } catch {
    return { files: [] };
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

// Имена приводит к фактическому регистру сама ФС. На чувствительном к регистру
// томе соседние One.svg и one.svg остаются разными путями.
const diskPath = (path) => existsSync(path) ? realpathSync.native(path) : path;
const pathSet = (repo, paths) => new Set(paths.map((path) => diskPath(resolve(repo, path))));

const repoPath = (repo, target) => relative(repo, target).split(sep).join("/");
const digest = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

// Без учёта совпадение с общим исходником позволяет исключить файл из сборки,
// но не доказывает право его удалить. Исходник мог измениться со времени подготовки.
const matchLegacySource = (root) => {
  const cwd = repoRoot(root);
  const git = (args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const hashes = new Set(topFiles("sketches", root)
    .filter((file) => file.endsWith(".svg")).map((file) => digest(resolve(root.shared, "sketches", file))));
  let historic;
  return (target, hash) => {
    if (hashes.has(hash)) return true;
    historic ??= new Set(git(["log", "--all", "--raw", "--no-abbrev", "--no-renames", "--format=", "--",
      ":(glob)video/_shared/sketches/*.svg"])
      .split("\n").flatMap((line) => line.split(" ", 4).slice(2)));
    return historic.has(git(["hash-object", "--", target]));
  };
};

const legacySketches = (root, protectedPaths, prior) => {
  const ignored = Object.create(null);
  const matches = prior ? null : matchLegacySource(root);
  for (const film of films(root)) {
    const dir = resolve(root.video, film, "film/assets/sketches");
    if (!existsSync(dir)) continue;
    const names = prior ? Object.keys(prior[film] ?? {}) : readdirSync(dir);
    for (const name of names) {
      if (!name.endsWith(".svg") || name.includes("/")) continue;
      const target = resolve(dir, name);
      if (!existsSync(target) || protectedPaths.has(diskPath(target)) || !statSync(target).isFile()) continue;
      const hash = digest(target);
      if (prior ? prior[film][name] === hash : matches(target, hash)) (ignored[film] ??= {})[name] = hash;
    }
  }
  return ignored;
};

const staleCopies = (root, files, protectedPaths) => {
  const out = [];
  for (const path of files) {
    const [, film, rel] = /^video\/([^/]+)\/film\/(.+)$/u.exec(path);
    const target = resolve(repoRoot(root), path);
    if (existsSync(target) && !protectedPaths.has(diskPath(target))) out.push({ film, rel, target });
  }
  return out;
};

const protectedCopies = (all, tracked) => new Set([...tracked, ...all.map(({ target }) => diskPath(target))]);

/** Копии, выпавшие из манифеста: их `prepare` удаляет, а `--check` называет расхождением. */
export const stale = (root = ROOT) => {
  const tracked = pathSet(repoRoot(root), [...trackedFiles(root)]);
  return staleCopies(root, readLedger(root).files, protectedCopies(copies(root), tracked));
};

/** Записать недостающие и устаревшие копии и убрать выпавшие из манифеста. */
export const prepare = (root = ROOT) => {
  const all = copies(root);
  const found = new Set(drift(root));
  // Сверка с Git до первой записи: вне клона команда отказывает, ничего не удаляя.
  const repo = repoRoot(root);
  const ledger = readLedger(root);
  const previous = pathSet(repo, ledger.files);
  const tracked = pathSet(repo, [...trackedFiles(root)]);
  const protectedPaths = protectedCopies(all, tracked);
  const gone = staleCopies(root, ledger.files, protectedPaths);
  const ignored = legacySketches(root, new Set([...tracked, ...previous]), ledger.legacySketches);
  const owned = new Set();
  let written = 0;
  for (const copy of all) {
    const path = repoPath(repo, copy.target);
    if (existsSync(copy.target) && !found.has(`${copy.film}: ${copy.rel} отличается от video/_shared`)) {
      const actual = diskPath(copy.target);
      if (previous.has(actual) && !tracked.has(actual)) owned.add(path);
      continue;
    }
    mkdirSync(dirname(copy.target), { recursive: true });
    copyFileSync(copy.source, copy.target);
    if (!tracked.has(diskPath(copy.target))) owned.add(path);
    written++;
  }
  let removed = 0;
  for (const { target } of gone) {
    unlinkSync(target);
    removed++;
  }
  const state = { files: [...owned].sort(), legacySketches: ignored };
  const file = ledgerPath(root);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, file);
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
