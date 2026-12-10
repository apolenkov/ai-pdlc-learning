#!/usr/bin/env node
// Единый источник общих файлов роликов: video/_shared → video/<ролик>/film.
//   node video/_shared/sync.mjs          материализует недостающие и устаревшие копии
//   node video/_shared/sync.mjs --check  только сверяет (код 1 при расхождении имеющихся копий)
// Копии в Git не хранятся: их список закрыт в .gitignore, источник — этот каталог. Так же, как
// kit.js собирает build-kit.mjs, а не хранит общий файл в каждом ролике.
// terms.json и набор скетчей заданы манифестами terms-films.json и sketch-sets.json: у роликов
// бывают разные словари и разные варианты одного имени скетча.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const video = resolve(here, "..");

// Исключения — варианты, которые нельзя заменить без пересборки опубликованного ролика.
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
export const CROSS_FILM = /^tools\/(?:sfx-.*\.ts|bed-loop\.ts|mix-v35\.ts|voice-only(?:-plan|-p6)?\.ts|duck\.py)$/u;

export const films = () =>
  readdirSync(video)
    .filter((d) => existsSync(`${video}/${d}/film`))
    .sort();
const blockFilms = () => films().filter((d) => d.startsWith("block-"));

const manifest = (name) => JSON.parse(readFileSync(resolve(here, name), "utf8"));
export const sketchSets = () => manifest("sketch-sets.json");
export const termsFilms = () => manifest("terms-films.json");

const topFiles = (dir) =>
  readdirSync(resolve(here, dir))
    .filter((f) => !f.endsWith(".d.mts") && statSync(resolve(here, dir, f)).isFile())
    .sort();
const sharedSource = (rel) => resolve(here, rel);

// Общие файлы, которые копируются в ролики как есть; terms и скетчи заданы манифестами.
export const shared = () => [
  ...topFiles("tools").map((f) => `tools/${f}`),
  ...topFiles("kit").map((f) => `kit/${f}`),
].filter((rel) => !CROSS_FILM.test(rel));

/** Полный список копий: источник → место в ролике. */
export const copies = () => {
  const out = [];
  const add = (source, film, rel) => out.push({ source, target: `${video}/${film}/film/${rel}`, film, rel });
  const sketches = sketchSets();
  const terms = termsFilms();
  for (const film of films()) {
    for (const rel of shared()) {
      if (EXCEPT[rel]?.includes(film)) continue;
      add(sharedSource(rel), film, rel);
    }
    if (terms[film]) add(sharedSource(terms[film]), film, "terms.json");
    for (const [target, source] of Object.entries(sketches[film] ?? {})) {
      add(resolve(here, "sketches", source), film, `assets/sketches/${target}`);
    }
    for (const name of topFiles("assets/fonts")) add(sharedSource(`assets/fonts/${name}`), film, `assets/fonts/${name}`);
    add(
      sharedSource(film === "landing-pdlc" ? "assets/gsap-landing-pdlc/gsap.min.js" : "assets/gsap/gsap.min.js"),
      film,
      "assets/gsap.min.js",
    );
    if (existsSync(resolve(here, "film/hyperframes.json"))) add(sharedSource("film/hyperframes.json"), film, "hyperframes.json");
  }
  for (const film of blockFilms()) {
    for (const name of ["AGENTS.md", "CLAUDE.md"]) add(sharedSource("film/AGENTS.md"), film, name);
  }
  return out;
};

/** Копии, которые есть на диске и отличаются от источника. */
export const drift = () => {
  const out = [];
  for (const { source, target, film, rel } of copies()) {
    if (!existsSync(target)) continue;
    if (!readFileSync(target).equals(readFileSync(source))) out.push(`${film}: ${rel} отличается от video/_shared`);
  }
  return out;
};

/** Копии, которых ещё нет: их создаёт `npm run video:prepare`. */
export const missing = () => copies().filter(({ target }) => !existsSync(target));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = drift();
  const absent = missing();
  if (process.argv.includes("--check")) {
    for (const line of found) console.error(line);
    if (absent.length) console.error(`не подготовлено: ${absent.length} файл(ов); npm run video:prepare`);
    console.log(found.length ? "копии расходятся с video/_shared" : `копии совпадают с video/_shared (${copies().length})`);
    process.exit(found.length ? 1 : 0);
  }
  let written = 0;
  for (const copy of copies()) {
    if (existsSync(copy.target) && !found.some((line) => line === `${copy.film}: ${copy.rel} отличается от video/_shared`)) continue;
    mkdirSync(dirname(copy.target), { recursive: true });
    copyFileSync(copy.source, copy.target);
    written++;
  }
  const left = drift();
  if (left.length) {
    for (const line of left) console.error(line);
    console.error("после подготовки копии всё ещё расходятся с video/_shared.");
    process.exit(1);
  }
  console.log(`подготовлено ${written} файл(ов); совпадает ${copies().length}`);
}
