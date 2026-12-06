import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const ROOT = resolve(import.meta.dirname, '..');
const CHANGES = resolve(ROOT, 'openspec/changes');

/** Ticked and open tasks of a `tasks.md`: lines like `- [x] 1.1 text` and `- [ ] 1.2 text`. */
const taskCounts = (text: string): { done: number; open: number } => {
  let done = 0;
  let open = 0;
  for (const line of text.split('\n')) {
    const mark = /^\s*[-*] \[([ xX])\]/u.exec(line)?.[1];
    if (mark === undefined) continue;
    if (mark === ' ') open += 1;
    else done += 1;
  }
  return { done, open };
};

/** Active changes whose tasks are all ticked and that still wait for `openspec archive`. */
const finishedActiveChanges = async (): Promise<string[]> => {
  const finished: string[] = [];
  for (const entry of await readdir(CHANGES, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'archive') continue;
    let text: string;
    try {
      text = await readFile(resolve(CHANGES, entry.name, 'tasks.md'), 'utf8');
    } catch {
      continue;
    }
    const { done, open } = taskCounts(text);
    if (done > 0 && open === 0) finished.push(entry.name);
  }
  return finished.sort();
};

await test('taskCounts counts ticked and open tasks and ignores other lines', () => {
  const text = [
    '## 1. Work',
    '',
    '- [x] 1.1 done',
    '- [X] 1.2 done too',
    '  - [ ] 1.3 nested and open',
    '* [x] 1.4 star bullet',
    'Plain text with [x] inside.',
    '- [ ] 1.5 open',
  ].join('\n');
  assert.deepEqual(taskCounts(text), { done: 3, open: 2 });
  assert.deepEqual(taskCounts(''), { done: 0, open: 0 });
});

await test('a change with every task ticked is archived', async () => {
  const finished = await finishedActiveChanges();
  assert.deepEqual(
    finished,
    [],
    `Every task is ticked in: ${finished.join(', ')}. Run \`npx --yes @fission-ai/openspec@2.3.0 archive <name> --yes\` for each.`,
  );
});
