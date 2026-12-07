// Общая проверка: исходники ролика из sources-manifest.json уже восстановлены на диск.
// Нужна до первой записи, копирования или платного синтеза: в свежем клоне mp3 ещё нет.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

/** Пути из манифеста, которых нет на диске; пустой массив, если манифеста у ролика нет. */
export const missingSources = (film, root = ROOT) => {
  const dir = resolve(root, "video", film);
  const manifestPath = resolve(dir, "sources-manifest.json");
  if (!existsSync(manifestPath)) return [];
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  return files
    .filter((file) => file && typeof file.path === "string")
    .map((file) => file.path)
    .filter((path) => path && !existsSync(resolve(dir, "film/assets", path)));
};

/** Останавливает работу до записи/синтеза, если ролик собран из нескачанного архива. */
export const assertSourcesRestored = (film, root = ROOT) => {
  const missing = missingSources(film, root);
  if (!missing.length) return;
  const shown = missing.slice(0, 3).join(", ") + (missing.length > 3 ? `, … (${missing.length})` : "");
  throw new Error(
    `${film}: исходники озвучки не восстановлены — нет ${shown}. Сначала выполните npm run video:fetch-sources`,
  );
};
