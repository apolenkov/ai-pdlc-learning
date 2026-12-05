import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export default async function prepare(target, _source, capture) {
  if (!capture) throw new Error('Pass the directory containing the English page.jpg and rects.json');
  const geometry = await readFile(join(capture, 'rects.json'), 'utf8');
  const { height, rects } = JSON.parse(geometry);
  if (!Number.isInteger(height) || !rects?.sdlc || !rects?.intent || !rects?.analysis || !rects?.help) {
    throw new Error('The English landing capture has no usable section geometry');
  }
  await copyFile(join(capture, 'page.jpg'), join(target, 'assets/page/page.jpg'));
  await writeFile(join(target, 'assets/page/rects.json'), geometry);
  const kit = join(target, 'kit/pagewin.js');
  await writeFile(kit, (await readFile(kit, 'utf8')).replace(/\/\*RECTS\*\/.*?\/\*END\*\//s, `/*RECTS*/${JSON.stringify(rects)}/*END*/`));
  const css = join(target, 'kit/pagewin.css');
  await writeFile(css, (await readFile(css, 'utf8')).replace(/^(\.pw-(?:layer|img) \{[^}]*?height: )\d+px;/gm, `$1${height}px;`));
  execFileSync(process.execPath, [join(target, 'tools/wrap-scene.mjs')], { stdio: 'inherit' });
}
