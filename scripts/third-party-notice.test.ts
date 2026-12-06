import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  NOTICE_FILE,
  ROOT,
  gsapSection,
  noticeProblems,
  trackedGsapCopies,
} from './third-party-notice-test-support.ts';

const HEADER =
  '/*!\n * GSAP 3.14.2\n * @license Copyright 2025, GreenSock. All rights reserved.\n */\n';
const NOTICE = (paths: string[], version = '3.14.2') =>
  `# Third-party notices\n\n## GSAP ${version}\n\n${paths.map((p) => `- \`${p}\``).join('\n')}\n\n## Другое\n\n- \`other/gsap.min.js\`\n`;

await test('каждый файл GSAP в дереве назван в THIRD_PARTY_NOTICES.md, а список не содержит лишнего', () => {
  const notice = readFileSync(resolve(ROOT, NOTICE_FILE), 'utf8');
  assert.deepEqual(noticeProblems(notice, trackedGsapCopies()), []);
});

await test('THIRD_PARTY_NOTICES.md называет лицензию GSAP, ее адрес и правообладателя', () => {
  const notice = readFileSync(resolve(ROOT, NOTICE_FILE), 'utf8');
  const section = gsapSection(notice);
  assert.ok(section, 'нет раздела GSAP');
  for (const phrase of [
    'Standard "No Charge" GSAP License',
    'https://gsap.com/community/standard-license',
    'Copyright 2025, GreenSock',
    'Copyright (©) 2025, Webflow',
    'Remove or alter any proprietary notices or branding from GSAP Products',
  ]) {
    assert.ok(notice.includes(phrase), `в файле нет: ${phrase}`);
  }
});

await test('копия GSAP, не названная в списке, дает расхождение', () => {
  const copies = [
    { path: 'a/gsap.min.js', header: HEADER },
    { path: 'b/gsap.min.js', header: HEADER },
  ];
  assert.deepEqual(noticeProblems(NOTICE(['a/gsap.min.js']), copies), [
    'путь не назван в списке: b/gsap.min.js',
  ]);
});

await test('путь из списка, которого нет в дереве, дает расхождение', () => {
  const copies = [{ path: 'a/gsap.min.js', header: HEADER }];
  assert.deepEqual(noticeProblems(NOTICE(['a/gsap.min.js', 'gone/gsap.min.js']), copies), [
    'в списке путь, которого нет в дереве: gone/gsap.min.js',
  ]);
});

await test('копия без заголовка с лицензией или другой версии дает расхождение', () => {
  const copies = [
    { path: 'a/gsap.min.js', header: '!function(){}' },
    { path: 'b/gsap.min.js', header: HEADER.replace('3.14.2', '3.13.0') },
  ];
  assert.deepEqual(noticeProblems(NOTICE(['a/gsap.min.js', 'b/gsap.min.js']), copies), [
    'нет заголовка с лицензией GreenSock: a/gsap.min.js',
    'версия в заголовке не 3.14.2: b/gsap.min.js',
  ]);
});

await test('путь другого раздела не считается списком GSAP, а отсутствие раздела тоже расхождение', () => {
  const copies = [{ path: 'other/gsap.min.js', header: HEADER }];
  assert.deepEqual(noticeProblems(NOTICE(['a/gsap.min.js']), copies), [
    'путь не назван в списке: other/gsap.min.js',
    'в списке путь, которого нет в дереве: a/gsap.min.js',
  ]);
  assert.deepEqual(noticeProblems('# Third-party notices\n', copies), [
    'в THIRD_PARTY_NOTICES.md нет раздела "## GSAP <версия>"',
  ]);
});
