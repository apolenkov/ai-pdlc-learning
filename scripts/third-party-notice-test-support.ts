import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');
export const NOTICE_FILE = 'THIRD_PARTY_NOTICES.md';

const GSAP_FILE = /(?:^|\/)gsap(?:\.min)?\.js$/;
const HEADER_LENGTH = 600;

export interface GsapCopy {
  path: string;
  header: string;
}

/** Отслеживаемые git файлы GSAP и начало каждого файла, где стоит заголовок с лицензией. */
export function trackedGsapCopies(): GsapCopy[] {
  const listing = execFileSync('git', ['ls-files', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return listing
    .split('\0')
    .filter((path) => GSAP_FILE.test(path))
    .map((path) => ({
      path,
      header: readFileSync(resolve(ROOT, path), 'utf8').slice(0, HEADER_LENGTH),
    }));
}

/** Раздел GSAP файла сторонних лицензий: от заголовка "## GSAP <версия>" до следующего заголовка второго уровня. */
export function gsapSection(notice: string): { version: string; text: string } | undefined {
  const start = /^## GSAP (\d+\.\d+\.\d+)$/m.exec(notice);
  if (start === null) return undefined;
  const rest = notice.slice(start.index + start[0].length);
  const next = /^## /m.exec(rest);
  return { version: start[1] ?? '', text: next === null ? rest : rest.slice(0, next.index) };
}

/** Пути из списка вида "- `путь/gsap.min.js`". */
export function listedPaths(sectionText: string): string[] {
  return [...sectionText.matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1] ?? '');
}

/** Расхождения между файлом сторонних лицензий и файлами GSAP в дереве; пустой список значит, что все сходится. */
export function noticeProblems(notice: string, copies: readonly GsapCopy[]): string[] {
  const section = gsapSection(notice);
  if (section === undefined) return [`в ${NOTICE_FILE} нет раздела "## GSAP <версия>"`];
  const problems: string[] = [];
  const listed = listedPaths(section.text);
  const tracked = new Set(copies.map((copy) => copy.path));
  for (const path of tracked) {
    if (!listed.includes(path)) problems.push(`путь не назван в списке: ${path}`);
  }
  for (const path of listed) {
    if (!tracked.has(path)) problems.push(`в списке путь, которого нет в дереве: ${path}`);
  }
  for (const copy of copies) {
    if (!/@license[^\n]*GreenSock/.test(copy.header)) {
      problems.push(`нет заголовка с лицензией GreenSock: ${copy.path}`);
    } else if (!copy.header.includes(`GSAP ${section.version}`)) {
      problems.push(`версия в заголовке не ${section.version}: ${copy.path}`);
    }
  }
  return problems;
}
