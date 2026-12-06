import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const CHANGES = resolve(import.meta.dirname, '../openspec/changes');

/**
 * A task line as OpenSpec 2.3.0 reads it (`dist/utils/task-progress.js`): any list marker
 * (`-`, `*`, `+`, `1.`, `1)`), then a box with at most one mark. Only `x` or `X` means done.
 */
const TASK_LINE = /^\s*(?:[-*+]|\d{1,9}[.)])\s*\[(?:\s*([^\]\s]?)\s*\](?![([])|\s+\])/; // no `u`, as in OpenSpec

/** Ticked and open tasks of a `tasks.md`. */
const taskCounts = (text: string): { done: number; open: number } => {
  let done = 0;
  let open = 0;
  for (const line of text.split('\n')) {
    const match = TASK_LINE.exec(line);
    if (match === null) continue;
    if ((match[1] ?? '').toLowerCase() === 'x') done += 1;
    else open += 1;
  }
  return { done, open };
};

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** Changes in `directory` (not `archive/`) whose tasks are all ticked and that wait for `openspec archive`. */
const finishedActiveChanges = async (directory: string): Promise<string[]> => {
  const finished: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'archive') continue;
    let text: string;
    try {
      text = await readFile(join(directory, entry.name, 'tasks.md'), 'utf8');
    } catch (error) {
      if (isMissing(error)) continue;
      throw error;
    }
    const { done, open } = taskCounts(text);
    if (done > 0 && open === 0) finished.push(entry.name);
  }
  return finished.sort();
};

await test('taskCounts reads task lines the way OpenSpec does', () => {
  const text = [
    '## 1. Work',
    '',
    '- [x] 1.1 done',
    '- [X] 1.2 done too',
    '  - [ ] 1.3 nested and open',
    '* [x] 1.4 star bullet',
    '+ [x] 1.5 plus bullet',
    '1. [x] 1.6 numbered',
    '2) [ ] 1.7 numbered and open',
    '- [~] 1.8 any other mark is open',
    '- [Link](doc.md) is a link, not a task',
    'Plain text with [x] inside.',
  ].join('\r\n');
  assert.deepEqual(taskCounts(text), { done: 5, open: 3 });
  assert.deepEqual(taskCounts(''), { done: 0, open: 0 });
});

await test('finishedActiveChanges names only active changes with every task ticked', async () => {
  const root = await mkdtemp(join(tmpdir(), 'openspec-changes-'));
  try {
    const tasks: Record<string, string | undefined> = {
      finished: '- [x] 1.1 a\n- [x] 1.2 b\n',
      'also-finished': '1. [X] a\n',
      'one-open': '- [x] 1.1 a\n- [ ] 1.2 b\n',
      empty: '',
      'no-tasks-file': undefined,
      'archive/inside-archive': '- [x] 1.1 a\n',
    };
    for (const [name, text] of Object.entries(tasks)) {
      await mkdir(join(root, name), { recursive: true });
      if (text !== undefined) await writeFile(join(root, name, 'tasks.md'), text);
    }
    await writeFile(join(root, 'README.md'), '- [x] a file, not a change\n');
    assert.deepEqual(await finishedActiveChanges(root), ['also-finished', 'finished']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await test('a change with every task ticked is archived', async () => {
  const finished = await finishedActiveChanges(CHANGES);
  assert.deepEqual(
    finished,
    [],
    `Every task is ticked in: ${finished.join(', ')}. Run \`npx --yes @fission-ai/openspec@2.3.0 archive <name> --yes\` for each.`,
  );
});
