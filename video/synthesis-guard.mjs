// Проверка перед озвучкой: платный синтез и перезапись сцен — только по явным флагам.
// Ничего не пишет и не ходит в сеть; отказ приходит одной ошибкой сразу по всем роликам.
import { existsSync, readFileSync } from "node:fs";

// Пара считается готовой, только если оба файла есть и непустые.
const pairOk = (pair) => {
  try {
    return Boolean(pair?.mp3 && pair?.alignment) && existsSync(pair.mp3) && existsSync(pair.alignment) && readFileSync(pair.mp3).length > 0 && readFileSync(pair.alignment).length > 0;
  } catch {
    return false;
  }
};

const exists = (path) => {
  try { return Boolean(path) && existsSync(path); } catch { return false; }
};

const sameBytes = (a, b) => {
  try { return readFileSync(a).equals(readFileSync(b)); } catch { return false; }
};

// Alignment сравнивается после JSON.parse + JSON.stringify: отступы не важны.
const sameAlignment = (a, b) => {
  try { return JSON.stringify(JSON.parse(readFileSync(a, "utf8"))) === JSON.stringify(JSON.parse(readFileSync(b, "utf8"))); } catch { return false; }
};

// Сцена расходится, если её файл существует и блок будет создан заново или файлы блока отличаются.
const sceneDiffers = (block, blockMissing) => {
  const scene = block.scene;
  if (!scene) return false;
  const mp3Exists = exists(scene.mp3);
  const alignExists = exists(scene.alignment);
  if (!mp3Exists && !alignExists) return false;
  if (blockMissing) return true;
  if (mp3Exists && !sameBytes(block.v3.mp3, scene.mp3)) return true;
  if (alignExists && !sameAlignment(block.v3.alignment, scene.alignment)) return true;
  return false;
};

/**
 * Проверяет ролики и блоки: [{ name, blocks: [{ id, v3: {mp3, alignment}, raw?, scene: {mp3, alignment} }] }].
 * Возвращает true, если синтез нужен (есть блоки без озвучки или передан --force).
 * Без разрешающего флага бросает одну ошибку со всеми роликами сразу.
 */
export const checkSynthesis = ({ films, synthesize = false, overwriteScenes = false, force = false }) => {
  if (!Array.isArray(films)) throw new Error("synthesis-guard: нужен список роликов");
  const parts = [];
  let needsSynthesis = false;
  for (const film of films) {
    const missingIds = [];
    const sceneIds = [];
    for (const block of film.blocks) {
      const missing = !pairOk(block.v3) || (block.raw !== undefined && !pairOk(block.raw));
      if (missing) { needsSynthesis = true; missingIds.push(block.id); }
      if (sceneDiffers(block, missing)) sceneIds.push(block.id);
    }
    if (missingIds.length && !synthesize && !force) parts.push(`${film.name}: блоки ${missingIds.join(", ")} — нужен --synthesize`);
    if (sceneIds.length && !overwriteScenes && !force) parts.push(`${film.name}: сцены ${sceneIds.join(", ")} — нужен --overwrite-scenes (заменит эти записи)`);
  }
  if (force) return true;
  if (parts.length) throw new Error(`озвучка не начата: ${parts.join("; ")}`);
  return needsSynthesis;
};
