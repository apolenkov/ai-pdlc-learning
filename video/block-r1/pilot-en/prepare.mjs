import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from '@babel/parser';

const cyrillic = /[А-Яа-яЁё]/u;

// Keep the Russian recording's word anchors. Only the pilot's painted text is translated.
const timingCalls = new Set(['t', 'tt', 'end', 'timeOf', 'Error', 'includes', 'indexOf']);
const cuts = {
  '00': [7.1, 34.3333333333],
  '0b': [41.4333333333, 24.9666666667],
  '07': [242.3, 22.1333333333],
  '08': [264.4333333333, 19.0666666667],
};

function translateScript(source, translate) {
  const edits = [];
  function visit(node, parent) {
    if (!node || typeof node !== 'object') return;
    const isText = node.type === 'StringLiteral' || node.type === 'TemplateElement';
    const anchor =
      parent?.type === 'CallExpression' &&
      parent.arguments[0] === node &&
      timingCalls.has(parent.callee.name ?? parent.callee.property?.name);
    const goalAnchor =
      parent?.type === 'ObjectProperty' && parent.key.value === 'goalAnchor' && parent.value === node;
    if (isText && !anchor && !goalAnchor) {
      const raw = source.slice(node.start, node.end);
      if (cyrillic.test(raw) && !raw.includes('Недостаточ')) {
        const english = translate(raw);
        edits.push([node.start, node.end, english]);
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc' || key === 'extra' || key.toLowerCase().includes('comments')) continue;
      if (Array.isArray(value)) value.forEach((child) => visit(child, node));
      else visit(value, node);
    }
  }
  visit(parse(source));
  for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0])) {
    source = source.slice(0, from) + text + source.slice(to);
  }
  return source;
}

export default async function prepare(target, source) {
  const glossary = new Map(
    (await readFile(join(source, 'pilot-en/glossary.tsv'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => line.split('\t')),
  );
  const pattern = new RegExp(
    [...glossary.keys()]
      .sort((a, b) => b.length - a.length)
      .map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|'),
    'g',
  );
  const translate = (text) =>
    text.replace(pattern, (word) => glossary.get(word)).replace(/[«»]/g, '”').replaceAll('1,5', '1.5');

  const compositions = join(target, 'compositions');
  for (const entry of await readdir(compositions)) {
    if (!entry.endsWith('.html')) continue;
    const path = join(compositions, entry);
    const english = (await readFile(path, 'utf8'))
      .replace(/<script>([\s\S]*?)<\/script>/g, (_, script) => `<script>${translateScript(script, translate)}</script>`)
      .replace(/^\s*Kit\.subtitles\(S,.*?\);\s*$/gm, '');
    await writeFile(path, english);
  }

  const kit = join(target, 'kit/kit.js');
  await writeFile(
    kit,
    (await readFile(kit, 'utf8'))
      .replaceAll('частей', 'parts')
      .replaceAll('Часть', 'Part')
      .replaceAll('Готово', 'Done'),
  );

  const index = join(target, 'index.html');
  let html = (await readFile(index, 'utf8')).replace(
    /(window.KIT_SCENES = )(.+?);<\/script>/,
    (_, prefix, json) => {
      const scenes = JSON.parse(json);
      for (const scene of Object.values(scenes)) {
        for (const key of ['title', 'chapter']) {
          if (scene[key]) scene[key] = translate(scene[key]);
        }
      }
      return prefix + JSON.stringify(scenes) + '</script>';
    },
  );
  for (const [scene, [start, duration]] of Object.entries(cuts)) {
    const clip = new RegExp(
      `(id="scene-${scene}" class="clip"[^\\n]*?data-start=")[^"]+(" data-duration=")[^"]+`,
    );
    if (!clip.test(html)) throw new Error(`Missing scene ${scene}`);
    html = html.replace(clip, (_, a, b) => `${a}${start}${b}${duration}`);
  }
  await writeFile(index, html);
}
