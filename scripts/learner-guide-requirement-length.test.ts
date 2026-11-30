import assert from 'node:assert/strict';
import { glob, readFile } from 'node:fs/promises';
import test from 'node:test';
import { guideContent } from './guide-content.ts';
import { isGuideId } from '../docs/pages/sdlc-development/guides/renderer/common.ts';
import { steps as renderSteps } from '../docs/pages/sdlc-development/guides/renderer/steps.ts';

// Mirrors buildCodeFenceMask of OpenSpec 2.2.0: a backtick opener's info string has no
// backtick, and only a bare fence of the same character and at least its length closes.
function fenceMask(lines: string[]): boolean[] {
  const mask: boolean[] = [];
  let marker = '';
  let length = 0;
  for (const line of lines) {
    if (!marker) {
      const open = /^\s*(`{3,}|~{3,})(.*)/u.exec(line);
      const isOpen = Boolean(open) && !(open![1]!.startsWith('`') && open![2]!.includes('`'));
      if (isOpen) [marker, length] = [open![1]![0]!, open![1]!.length];
      mask.push(isOpen);
      continue;
    }
    const close = /^\s*(`{3,}|~{3,})\s*$/u.exec(line);
    if (close && close[1]![0] === marker && close[1]!.length >= length) marker = '';
    mask.push(true);
  }
  return mask;
}

// Mirrors extractRequirementBody of OpenSpec 2.2.0: fenced lines are skipped, the body
// ends at the next header, and blank and **Key**: metadata lines do not count.
function requirementBody(lines: string[]): string {
  const mask = fenceMask(lines);
  const captured: string[] = [];
  const metadata: string[] = [];
  for (const [index, line] of lines.entries()) {
    if (mask[index]) continue;
    if (/^#{1,6}\s/u.test(line)) break;
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^\*\*[^*]+\*\*:/u.test(trimmed)) metadata.push(trimmed);
    else captured.push(trimmed);
  }
  return (captured.length > 0 ? captured : metadata).join('\n');
}

function checkRequirements(markdown: string, source: string): number {
  let count = 0;
  let inRequirementsSection = false;
  let offset = 0;
  for (const section of markdown.split(/^(?=#{1,6}[ \t]|`{3}|~{3})/mu)) {
    const start = offset;
    offset += section.length;
    const [heading, ...lines] = section.split(/\r?\n/u);
    if (/^#{1,2}[ \t]/u.test(heading!))
      inRequirementsSection = heading === '## Требования и сценарии';
    // The plain course template has its own paragraph limit. OpenSpec checks Requirement bodies.
    const plainRules = inRequirementsSection && heading === '### ПРАВИЛА';
    if (!plainRules && !/^###\s+Requirement:/iu.test(heading!)) continue;
    const rules = plainRules
      ? lines.join('\n').split(/\n\s*\n/u)
      : [requirementBody(markdown.slice(start).split(/\r?\n/u).slice(1))];
    for (const paragraph of rules) {
      const rule = paragraph.trim();
      if (!rule) continue;
      assert.ok(
        rule.length <= 500,
        `${source} / ${heading}: ${rule.length} characters (limit 500)`,
      );
      count++;
    }
  }
  return count;
}

await test('requirement text is counted like the OpenSpec 2.2.0 body reader', () => {
  const sample = (fence: string[], tail: number) =>
    [
      '### Requirement: Fenced example',
      '',
      `The system SHALL ${'x'.repeat(283)}`,
      '',
      ...fence,
      '',
      'y'.repeat(tail),
      '',
      '#### Scenario: Example',
    ].join('\n');
  const block = ['```', 'code that OpenSpec skips', '```'];
  assert.equal(checkRequirements(sample(block, 199), 'block'), 1);
  assert.throws(() => checkRequirements(sample(block, 206), 'block'), /507 characters/u);
  // A shorter fence inside a longer block does not close it.
  const nested = ['````', '```', 'still code', '````'];
  assert.throws(() => checkRequirements(sample(nested, 206), 'nested'), /507 characters/u);
  // ```npm test``` is inline code, so OpenSpec counts it as text.
  assert.throws(
    () => checkRequirements(sample(['```npm test```'], 191), 'inline'),
    /507 characters/u,
  );
});

await test('the step for writing a delta explains strict headings, scenario steps and the requirement length limit', () => {
  const step = guideContent.stages['3'].steps.find((item) =>
    item.title.replaceAll('\u00a0', ' ').includes('Соберите накопительные требования и план'),
  );
  assert.ok(step, 'missing requirements step');
  const text = renderSteps([step], '3', '')
    .replace(/<[^>]+>/gu, '')
    .replace(/\s+/gu, ' ');
  for (const section of ['ADDED', 'MODIFIED', 'REMOVED', 'RENAMED']) {
    assert.ok(text.includes(`## ${section} Requirements`));
  }
  assert.match(text, /openspec validate --strict/u);
  assert.match(text, /missing a WHEN\/GIVEN step[^.]*WHEN или условие GIVEN/u);
  assert.match(text, /missing a THEN step[^.]*результат[^.]*THEN/u);
  assert.match(text, /текст каждого требования 500 символами/u);
  assert.match(text, /Заголовок и сценарии в этот предел не входят/u);
});

function checkCodeBlocks(html: string, source: string): number {
  let count = 0;
  for (const [, code] of html.matchAll(
    /<pre\b[^>]*>\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/giu,
  )) {
    const markdown = code!.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    count += checkRequirements(markdown, source);
  }
  return count;
}

await test('OpenSpec requirement bodies and plain course template rules fit their length limits', async () => {
  for (const [id, guide] of Object.entries(guideContent.stages)) {
    assert.ok(isGuideId(id));
    const count = checkCodeBlocks(renderSteps(guide.steps, id, ''), id);
    if (['1', '2', '3', '4-legacy'].includes(id))
      assert.ok(count > 0, `no requirements found in ${id}`);
  }
  const documents = [
    'docs/pages/sdlc-development/**/*.{md,html}',
    'standards/sdlc-analysis-standard/examples/**/*.{md,html}',
    'standards/sdlc-analysis-standard/templates/**/*.{md,html}',
  ];
  for (const pattern of documents) {
    let matched = false;
    for await (const path of glob(pattern)) {
      matched = true;
      const content = await readFile(path, 'utf8');
      if (path.endsWith('.md')) checkRequirements(content, path);
      else checkCodeBlocks(content, path);
    }
    assert.ok(matched, `no files matched ${pattern}`);
  }
});

await test('plain specification rules are trimmed paragraphs under the requirements heading', () => {
  const example = (rule: string) =>
    `## Требования и сценарии\n### ПРАВИЛА\nПервое правило.\n\n  ${rule}  \n\n## Пояснения\n### ПРАВИЛА\n${'x'.repeat(600)}`;
  assert.equal(checkRequirements(example('a'.repeat(500)), 'template'), 2);
  assert.throws(() => checkRequirements(example('a'.repeat(501)), 'template'), /501 characters/u);
});

await test('the 500-character limit includes continuation lines and excludes scenarios', () => {
  const example = (body: string) =>
    `### Requirement: Sample\n\n${body}\n\n#### Scenario: Sample\n- **THEN** ${'x'.repeat(550)}`;
  const body = `${'a'.repeat(250)}\n${'b'.repeat(249)}`;
  assert.equal(checkRequirements(example(body), 'boundary'), 1);
  assert.throws(() => checkRequirements(example(body + 'c'), 'boundary'), /501 characters/u);
});
