#!/usr/bin/env node
// Проверка согласованного набора: в Git не должно быть двух файлов роликов с одинаковым SHA-256.
//   node video/_shared/dedupe.mjs           печатает сводку
//   node video/_shared/dedupe.mjs --check   код 1, если дубль вернулся
//   node video/_shared/dedupe.mjs --json    сводка и группы для реестра
// Смотри video/_shared/SHARED.md: что входит в набор и почему исключены порождаемые файлы,
// входы озвучки и настройки конкретного проекта HyperFrames.
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { EXCEPT } from "./sync.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");

const GENERATED = [
  /\/film\/kit\/kit\.js$/u,
  /\/film\/kit\/sketches\.js$/u,
  /\/film\/kit\/\.gitattributes$/u,
];
const VOICE = /\/film\/assets\/vo[^/]*\//u;
const PROJECT_META = [
  /\/film\/meta\.json$/u,
  /\/film\/package\.json$/u,
  /\/film\/\.gitignore$/u,
  /\/pilot-en\//u,
  /\/film\/compositions\/[^/]+\.meta\.json$/u,
  /\/film\/work\//u,
  /\/film\/assets\/rec\//u,
  /\/course-film\//u,
];

/** Фильм ролика и путь внутри film/ для сверки с исключениями вариантов. */
const variant = (path) => {
  const match = /^video\/([^/]+)\/film\/(.+)$/u.exec(path);
  return match ? { film: match[1], rel: match[2] } : undefined;
};

/** Файл входит в согласованный набор, а не в документированные исключения. */
export const inAgreedSet = (path) => {
  if (!path.startsWith("video/") || path.startsWith("video/_shared/")) return false;
  if (GENERATED.some((re) => re.test(path))) return false;
  if (VOICE.test(path)) return false;
  if (PROJECT_META.some((re) => re.test(path))) return false;
  const item = variant(path);
  if (item && EXCEPT[item.rel]?.includes(item.film)) return false;
  return true;
};

/** Группы отслеживаемых файлов с одинаковым blob SHA-256; пустой список — дублей нет. */
export const duplicateGroups = (cwd = root) => {
  const listing = execFileSync("git", ["ls-files", "-s", "-z", "--", "video"], {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const byHash = new Map();
  for (const entry of listing.split("\0")) {
    if (!entry) continue;
    const [meta, path] = entry.split("\t");
    const hash = meta.split(" ")[1];
    const list = byHash.get(hash) ?? [];
    list.push(path);
    byHash.set(hash, list);
  }
  // Источник video/_shared в набор не входит, но пара «копия ролика + _shared» — дубль:
  // именно так в индекс возвращается копия общего файла. Два и более файла набора — тоже дубль.
  // Группы только из исключений и _shared не считаем.
  return [...byHash.values()]
    .filter((paths) => {
      const agreed = paths.filter((path) => inAgreedSet(path));
      return agreed.length > 1 || (agreed.length === 1 && paths.some((path) => path.startsWith("video/_shared/")));
    })
    .sort((a, b) => b.length - a.length);
};

/** Числа для реестра: группы, копии, лишние копии и байты лишних копий. */
export const duplicateReport = (cwd = root) => {
  const groups = duplicateGroups(cwd);
  let copies = 0;
  let extra = 0;
  let bytes = 0;
  for (const paths of groups) {
    const size = statSync(resolve(cwd, paths[0])).size;
    copies += paths.length;
    extra += paths.length - 1;
    bytes += (paths.length - 1) * size;
  }
  return { groups: groups.length, copies, extra, bytes, paths: groups };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = duplicateReport();
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.groups === 0) {
    console.log("дублей согласованного набора нет");
  } else {
    for (const paths of report.paths) console.error(paths.join(" = "));
    console.error(`дублей: ${report.groups} групп, ${report.extra} лишних копий, ${report.bytes} Б`);
  }
  process.exit(process.argv.includes("--check") && report.groups > 0 ? 1 : 0);
}
