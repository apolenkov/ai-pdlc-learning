import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const [film, destination, capture] = process.argv.slice(2);
if (!film || !destination || !/^[a-z0-9-]+$/.test(film)) {
  throw new Error('Usage: node video/_shared/pilot-en/prepare.mjs <film> <new local working directory> [capture dir]');
}
const target = resolve(destination);
if (target === root.slice(0, -1) || target.startsWith(root)) {
  throw new Error('Prepare the pilot outside the repository');
}
const video = join(root, 'video', film);
const pilot = join(video, 'pilot-en');
async function optional(path) {
  return readFile(path, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
}
const indexData = JSON.parse(await optional(join(pilot, 'scenes.json')) ?? '{}');
const changes = Array.isArray(indexData)
  ? Object.assign({}, ...await Promise.all(indexData.map(async (part) => {
    if (typeof part !== 'string' || !/^[a-z0-9-]+\.json$/.test(part)) {
      throw new Error(`Invalid scene parts index for ${film}`);
    }
    return JSON.parse(await readFile(join(pilot, 'scenes', part), 'utf8'));
  })))
  : indexData;
await mkdir(target);
const generated = new Set(['.hyperframes', 'node_modules', 'renders', 'snapshots']);
await cp(join(video, 'film'), target, {
  recursive: true,
  dereference: true,
  filter: (path) => !generated.has(basename(path)),
});
for (const [file, replacements] of Object.entries(changes)) {
  const path = resolve(target, file);
  if (!path.startsWith(target + sep)) throw new Error(`Invalid pilot path: ${file}`);
  let text = await readFile(path, 'utf8');
  for (const [from, to] of replacements) {
    if (!text.includes(from)) throw new Error(`${file}: missing ${from}`);
    text = text.replaceAll(from, to);
  }
  if (file.startsWith('compositions/')) {
    text = text.replace(/^([ \t]*)Kit\.subtitles\(S,.*?\);[ \t]*/gm, '$1');
  }
  await writeFile(path, text);
}
const custom = join(pilot, 'prepare.mjs');
if (await optional(custom)) {
  const { default: configure } = await import(pathToFileURL(custom));
  await configure(target, video, capture);
}
const index = join(target, 'index.html');
const indexHtml = await readFile(index, 'utf8');
await writeFile(index, indexHtml.replace('lang="ru"', 'lang="en"').replaceAll(/<audio\b[^>]*>[\s\S]*?<\/audio>/gi, ''));
