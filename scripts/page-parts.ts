import { readdirSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAP_START, spliceCourseMap } from './course-map.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Course pages larger than the agent-size-guard limit are a shell plus parts (TASK-1065). */
export const PAGE_SOURCE = 'docs/pages/sdlc-development';
/** A part marker: `<!-- page-part: name -->`, the name is a file in `<page dir>/<page name without .html>/`. */
export const PART_MARKER = /<!-- page-part: ([A-Za-z0-9][A-Za-z0-9._-]*) -->/gu;
/** The generated course map lives next to the parts and is spliced between its own markers, not by a page-part marker. */
export const COURSE_MAP_PART = 'course-map.html';
/** agent-size-guard stops a commit that grows a file over this many bytes. */
export const SIZE_LIMIT = 20_000;

/** The directory that holds the parts of a page. */
export const partsDirectory = (page: string): string =>
  resolve(dirname(page), basename(page, '.html'));

const label = (path: string, root: string): string => relative(root, path).split(sep).join('/');

/** A part is stored with one trailing LF, as editors save it; the LF is not part of the page. */
const partText = (text: string): string => text.replace(/\r?\n$/u, '');

type Reader = { names: string[]; read: (name: string) => string | undefined };

const assemble = (shell: string, page: string, parts: Reader, root: string): string => {
  const used = new Set<string>();
  const html = shell.replace(PART_MARKER, (_marker, name: string) => {
    const where = `${label(page, root)}: part ${name}`;
    if (used.has(name)) throw new Error(`${where} is used twice`);
    used.add(name);
    const text = parts.read(name);
    if (text === undefined)
      throw new Error(`${where} is missing in ${label(partsDirectory(page), root)}/`);
    return partText(text);
  });
  if (/<!--\s*page-part(?![\w-])/u.test(html))
    throw new Error(
      `${label(page, root)}: malformed page-part marker, expected <!-- page-part: name --> with a name of letters, digits, . _ -`,
    );
  const unused = parts.names.filter((name) => name !== COURSE_MAP_PART && !used.has(name));
  if (unused.length)
    throw new Error(
      `${label(page, root)}: no page-part marker for ${unused.map((name) => `${label(partsDirectory(page), root)}/${name}`).join(', ')}`,
    );
  const map = parts.names.includes(COURSE_MAP_PART) ? parts.read(COURSE_MAP_PART) : undefined;
  if (map !== undefined) return spliceCourseMap(html, map, label(page, root));
  if (html.includes(MAP_START) && basename(page) !== COURSE_MAP_PART)
    throw new Error(
      `${label(page, root)}: ${COURSE_MAP_PART} is missing in ${label(partsDirectory(page), root)}/ (node --experimental-strip-types scripts/course-map.ts --write)`,
    );
  return html;
};

const pagePath = (page: string, root: string): string =>
  isAbsolute(page)
    ? page
    : resolve(root, page.startsWith('docs/') ? page : `${PAGE_SOURCE}/${page}`);

/** The page as the site publishes it: the shell with its parts and generated course map put in. */
export const readPageSource = async (page: string, root: string = ROOT): Promise<string> => {
  const path = pagePath(page, root);
  const directory = partsDirectory(path);
  const names = await readdir(directory).catch(() => [] as string[]);
  const texts = new Map(
    await Promise.all(
      names.map(async (name) => [name, await readFile(resolve(directory, name), 'utf8')] as const),
    ),
  );
  return assemble(
    await readFile(path, 'utf8'),
    path,
    { names, read: (name) => texts.get(name) },
    root,
  );
};

/** The synchronous twin of `readPageSource` for callers that cannot await. */
export const readPageSourceSync = (page: string, root: string = ROOT): string => {
  const path = pagePath(page, root);
  const directory = partsDirectory(path);
  let names: string[] = [];
  try {
    names = readdirSync(directory);
  } catch {
    names = [];
  }
  const read = (name: string): string | undefined =>
    names.includes(name) ? readFileSync(resolve(directory, name), 'utf8') : undefined;
  return assemble(readFileSync(path, 'utf8'), path, { names, read }, root);
};
