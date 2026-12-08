import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Structural checks only: the linter does not assess whether a section describes
// a problem, rather than a solution. Reviewers check meaning.

export type IntentLintMode = 'analysis' | 'stage1';

export interface IntentViolation {
  readonly rule: string;
  readonly message: string;
}

interface SectionLabels {
  readonly problem: string;
  readonly outcome: string;
  readonly boundaries: string;
  readonly success: string;
  readonly questions: string;
  readonly plan: string;
  readonly risks: string;
}

interface IntentMessages {
  readonly headerMissing: (field: string) => string;
  readonly placeholderField: (field: string) => string;
  readonly placeholderSection: (section: string) => string;
  readonly placeholderPlanRow: (id: string) => string;
  readonly sectionMissing: (section: string) => string;
  readonly measurementMissing: (section: string, field: string) => string;
  readonly undefinedReason: (field: string, undefinedTerm: string) => string;
  readonly planMissing: (section: string) => string;
  readonly planRowShort: () => string;
  readonly planId: (id: string) => string;
  readonly duplicateId: (id: string) => string;
  readonly emptyCell: (id: string) => string;
  readonly mixedLanguage: () => string;
  readonly summary: (count: number, mode: IntentLintMode) => string;
  readonly success: (mode: IntentLintMode) => string;
}

interface LanguageRules {
  readonly headerFields: readonly string[];
  readonly assistantField: string;
  readonly sections: SectionLabels;
  readonly measurementFields: readonly string[];
  readonly undefinedPattern: RegExp;
  readonly undefinedTerm: string;
  readonly reasonPattern: RegExp;
  readonly messages: IntentMessages;
}

const LANGUAGE_RULES = {
  ru: {
    headerFields: ['Инициатор', 'Владелец решения', 'Состояние', 'Источник'],
    assistantField: 'Помощник (аналитик)',
    sections: {
      problem: 'Проблема',
      outcome: 'Результат',
      boundaries: 'Границы',
      success: 'Признаки успеха',
      questions: 'Открытые вопросы',
      plan: 'План изменений',
      risks: 'Риски',
    },
    measurementFields: [
      'Метрика',
      'До',
      'Цель',
      'Срок проверки',
      'Способ измерения',
      'Ответственный',
    ],
    undefinedPattern: /не\s+определ[её]н[оаы]?/iu,
    undefinedTerm: 'не определено',
    reasonPattern: /[-—:][\s\S]*\S/u,
    messages: {
      headerMissing: (field) => `Шапка без поля «${field}» или поле пустое.`,
      placeholderField: (field) => `Поле «${field}» содержит заглушку <…>.`,
      placeholderSection: (section) => `Раздел «${section}» содержит заглушку <…>.`,
      placeholderPlanRow: (id) => `Строка «${id}» содержит заглушку <…>.`,
      sectionMissing: (section) => `Раздел «${section}» отсутствует или пустой.`,
      measurementMissing: (section, field) => `«${section}» без поля «${field}» или поле пустое.`,
      undefinedReason: (field, term) =>
        `Поле «${field}»: «${term}» допустимо только с причиной после тире или двоеточия.`,
      planMissing: (section) => `Раздел «${section}» без таблицы изменений.`,
      planRowShort: () => 'Строка «Плана изменений» короче шести ячеек.',
      planId: (id) => `Идентификатор «${id}» не вида change-N.`,
      duplicateId: (id) => `Идентификатор «${id}» повторяется.`,
      emptyCell: (id) => `Строка «${id}» содержит пустую ячейку.`,
      mixedLanguage: () => 'В шаблоне намерения смешаны языки.',
      summary: (count, mode) => `intent lint: ${count} нарушений (режим ${mode})`,
      success: (mode) => `intent lint passed (режим ${mode})`,
    },
  },
  en: {
    headerFields: ['Initiator', 'Decision owner', 'Status', 'Source'],
    assistantField: 'Assistant (analyst)',
    sections: {
      problem: 'Problem',
      outcome: 'Outcome',
      boundaries: 'Boundaries',
      success: 'Success Measures',
      questions: 'Open Questions',
      plan: 'Change Plan',
      risks: 'Risks',
    },
    measurementFields: [
      'Metric',
      'Baseline',
      'Target',
      'Review date',
      'Measurement method',
      'Owner',
    ],
    undefinedPattern: /\bnot\s+determined\b/iu,
    undefinedTerm: 'not determined',
    reasonPattern: /[-—:;][\s\S]*\S/u,
    messages: {
      headerMissing: (field) => `Header is missing field "${field}" or it is empty.`,
      placeholderField: (field) => `Field "${field}" contains a placeholder <…>.`,
      placeholderSection: (section) => `Section "${section}" contains a placeholder <…>.`,
      placeholderPlanRow: (id) => `Change Plan row "${id}" contains a placeholder <…>.`,
      sectionMissing: (section) => `Section "${section}" is missing or empty.`,
      measurementMissing: (section, field) =>
        `"${section}" is missing field "${field}" or it is empty.`,
      undefinedReason: (field, term) =>
        `Field "${field}": "${term}" is allowed only with a reason after a dash, colon, or semicolon.`,
      planMissing: (section) => `Section "${section}" has no change table.`,
      planRowShort: () => 'A "Change Plan" row has fewer than six cells.',
      planId: (id) => `Identifier "${id}" must use the form change-N.`,
      duplicateId: (id) => `Identifier "${id}" is repeated.`,
      emptyCell: (id) => `The "${id}" row contains an empty cell.`,
      mixedLanguage: () => 'Intent template mixes language markers.',
      summary: (count, mode) => `intent lint: ${count} violations (mode ${mode})`,
      success: (mode) => `intent lint passed (mode ${mode})`,
    },
  },
  he: {
    headerFields: ['יוזם', 'בעל ההחלטה', 'מצב', 'מקור'],
    assistantField: 'עוזר (אנליסט)',
    sections: {
      problem: 'בעיה',
      outcome: 'תוצאה',
      boundaries: 'גבולות',
      success: 'סימני הצלחה',
      questions: 'שאלות פתוחות',
      plan: 'תוכנית שינויים',
      risks: 'סיכונים',
    },
    measurementFields: ['מדד', 'ערך בסיס', 'יעד', 'תאריך בדיקה', 'שיטת מדידה', 'אחראי'],
    undefinedPattern: /לא\s+נקבע/iu,
    undefinedTerm: 'לא נקבע',
    reasonPattern: /[-—:：][\s\S]*\S/u,
    messages: {
      headerMissing: (field) => `הכותרת חסרה את השדה «${field}» או שהשדה ריק.`,
      placeholderField: (field) => `השדה «${field}» מכיל מציין מקום <…>.`,
      placeholderSection: (section) => `הסעיף «${section}» מכיל מציין מקום <…>.`,
      placeholderPlanRow: (id) => `בשורה «${id}» בטבלת השינויים יש מציין מקום <…>.`,
      sectionMissing: (section) => `הסעיף «${section}» חסר או ריק.`,
      measurementMissing: (section, field) => `בסעיף «${section}» חסר השדה «${field}» או שהוא ריק.`,
      undefinedReason: (field, term) =>
        `בשדה «${field}» הערך «${term}» מותר רק אם מציינים אחריו סיבה באמצעות מקף או נקודתיים.`,
      planMissing: (section) => `בסעיף «${section}» חסרה טבלת שינויים.`,
      planRowShort: () => 'בשורה בטבלת השינויים יש פחות משש עמודות.',
      planId: (id) => `המזהה «${id}» חייב להיות בתבנית change-N.`,
      duplicateId: (id) => `המזהה «${id}» מופיע יותר מפעם אחת.`,
      emptyCell: (id) => `בשורה «${id}» יש תא ריק.`,
      mixedLanguage: () => 'תבנית הכוונה משלבת סימוני שפה.',
      summary: (count, mode) => `intent lint: נמצאו ${count} הפרות (מצב ${mode})`,
      success: (mode) => `intent lint passed (מצב ${mode})`,
    },
  },
} satisfies Record<string, LanguageRules>;

export type IntentLanguage = keyof typeof LANGUAGE_RULES;

const rulesFor = (language: IntentLanguage): LanguageRules => LANGUAGE_RULES[language];

const placeholderPattern = /<[^<>\n]*>/u;
const changeIdPattern = /^change-\d+$/u;

interface Section {
  readonly title: string;
  readonly body: string;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

const parseSections = (markdown: string): Section[] => {
  const pattern = /^##\s+(.+?)\s*$/gmu;
  const matches = [...markdown.matchAll(pattern)];
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const next =
      index + 1 < matches.length ? (matches[index + 1]?.index ?? markdown.length) : markdown.length;
    return { title: match[1]?.trim() ?? '', body: markdown.slice(start, next) };
  });
};

const findSection = (sections: Section[], name: string): Section | undefined =>
  sections.find(
    (section) =>
      section.title === name ||
      section.title.startsWith(`${name} `) ||
      section.title.startsWith(`${name}[`),
  );

// A field starts a line or follows a sentence end (optionally through a closing quote
// and list markers). A bare closing quote and an abbreviation period such as "англ."
// are not sentence boundaries.
const listMarker = String.raw`(?:(?:>[\p{Zs}\t]*)|(?:[-+*][\p{Zs}\t]+)|(?:\d+[.)][\p{Zs}\t]+))`;
const lineBoundary = String.raw`^\uFEFF?[\p{Zs}\t]*(?:${listMarker})*`;
const sentenceBoundary = String.raw`(?<!англ)(?<!Англ)[.!?][»”’"']?[\p{Zs}\t]+(?:${listMarker})*`;

const fieldPrefix = (field: string): string => {
  const boundary = `(?:${lineBoundary}|${sentenceBoundary})`;
  return `${boundary}${escapeRegExp(field)}[\\p{Zs}\\t]*:`;
};

const fieldValue = (
  text: string,
  field: string,
  stopFields: readonly string[] = [],
): string | undefined => {
  const stops = stopFields.filter((stop) => stop !== field);
  const boundary = `[\\r\\n\\u2028\\u2029]`;
  const followingField = stops.length
    ? `[.!?][\\p{Zs}\\t]+(?:(?:>[\\p{Zs}\\t]*)|(?:[-+*][\\p{Zs}\\t]+))*(?:${stops
        .map(escapeRegExp)
        .join('|')})[\\p{Zs}\\t]*:`
    : '';
  const stop = stops.length
    ? `(?=${followingField}|${boundary}|$)`
    : `(?=${boundary}|$)`;
  const value = new RegExp(
    `${fieldPrefix(field)}[\\p{Zs}\\t]*([^\\r\\n\\u2028\\u2029]*?)${stop}`,
    'mu',
  ).exec(text)?.[1];
  return value?.trim();
};

const splitRow = (line: string): string[] => {
  const cells = line
    .trim()
    .split('|')
    .map((cell) => cell.trim());
  if (cells[0] === '') cells.shift();
  if (cells[cells.length - 1] === '') cells.pop();
  return cells;
};

const allSectionLabels = (rules: LanguageRules): string[] => Object.values(rules.sections);

const startsField = (text: string, field: string): boolean =>
  new RegExp(fieldPrefix(field), 'mu').test(text);

const hasLanguageMarkers = (rules: LanguageRules, header: string, sections: Section[]): boolean =>
  [...rules.headerFields, rules.assistantField].some((field) => startsField(header, field)) ||
  allSectionLabels(rules).some((name) => findSection(sections, name) !== undefined);

const selectLanguage = (
  markdown: string,
  sections: Section[],
): { readonly language?: LanguageRules; readonly mixed: boolean } => {
  const firstSection = markdown.search(/^##\s+.+?$/mu);
  const header = firstSection === -1 ? markdown : markdown.slice(0, firstSection);
  const detected = Object.values(LANGUAGE_RULES).filter((rules) =>
    hasLanguageMarkers(rules, header, sections),
  );
  if (detected.length > 1) return { mixed: true };
  return { language: detected[0] ?? rulesFor('ru'), mixed: false };
};

const lintHeader = (header: string, rules: LanguageRules, violations: IntentViolation[]): void => {
  const { messages } = rules;
  for (const field of rules.headerFields) {
    const value = fieldValue(header, field);
    if (value === undefined || value === '') {
      violations.push({ rule: 'header-field', message: messages.headerMissing(field) });
    } else if (placeholderPattern.test(value)) {
      violations.push({ rule: 'placeholder', message: messages.placeholderField(field) });
    }
  }
  const assistant = fieldValue(header, rules.assistantField);
  if (assistant !== undefined && placeholderPattern.test(assistant)) {
    violations.push({
      rule: 'placeholder',
      message: messages.placeholderField(rules.assistantField),
    });
  }
};

const lintSections = (
  sections: Section[],
  names: readonly string[],
  rules: LanguageRules,
  violations: IntentViolation[],
): Map<string, Section> => {
  const found = new Map<string, Section>();
  for (const name of names) {
    const section = findSection(sections, name);
    if (section === undefined || section.body.trim() === '') {
      violations.push({ rule: 'empty-section', message: rules.messages.sectionMissing(name) });
    } else {
      found.set(name, section);
      if (placeholderPattern.test(section.body)) {
        violations.push({ rule: 'placeholder', message: rules.messages.placeholderSection(name) });
      }
    }
  }
  return found;
};

const hasReason = (value: string, undefinedPattern: RegExp, reasonPattern: RegExp): boolean => {
  const match = undefinedPattern.exec(value);
  if (match === null || match.index === undefined) return true;
  return reasonPattern.test(value.slice(match.index + match[0].length));
};

const lintMeasurements = (
  body: string,
  rules: LanguageRules,
  violations: IntentViolation[],
): void => {
  for (const field of rules.measurementFields) {
    const value = fieldValue(body, field, rules.measurementFields);
    if (value === undefined || value === '') {
      violations.push({
        rule: 'measurement-field',
        message: rules.messages.measurementMissing(rules.sections.success, field),
      });
    } else if (placeholderPattern.test(value)) {
      violations.push({ rule: 'placeholder', message: rules.messages.placeholderField(field) });
    } else if (!hasReason(value, rules.undefinedPattern, rules.reasonPattern)) {
      violations.push({
        rule: 'undefined-without-reason',
        message: rules.messages.undefinedReason(field, rules.undefinedTerm),
      });
    }
  }
};

const lintPlanTable = (body: string, rules: LanguageRules, violations: IntentViolation[]): void => {
  const lines = body.split('\n').filter((line) => line.trim().startsWith('|'));
  if (lines.length < 3) {
    violations.push({
      rule: 'plan-table',
      message: rules.messages.planMissing(rules.sections.plan),
    });
    return;
  }
  const rows = lines
    .slice(2)
    .map(splitRow)
    .filter((cells) => cells.length > 0);
  if (rows.length === 0) {
    violations.push({
      rule: 'plan-table',
      message: rules.messages.planMissing(rules.sections.plan),
    });
    return;
  }
  const seen = new Set<string>();
  for (const cells of rows) {
    if (cells.length < 6) {
      violations.push({ rule: 'plan-table', message: rules.messages.planRowShort() });
      continue;
    }
    const id = cells[0] ?? '';
    if (!changeIdPattern.test(id)) {
      violations.push({ rule: 'plan-id', message: rules.messages.planId(id) });
    } else if (seen.has(id)) {
      violations.push({ rule: 'duplicate-change-id', message: rules.messages.duplicateId(id) });
    } else {
      seen.add(id);
    }
    for (const cell of cells) {
      if (cell === '') {
        violations.push({ rule: 'empty-plan-cell', message: rules.messages.emptyCell(id) });
        break;
      }
      if (placeholderPattern.test(cell)) {
        violations.push({ rule: 'placeholder', message: rules.messages.placeholderPlanRow(id) });
        break;
      }
    }
  }
};

export const lintIntent = (
  markdown: string,
  mode: IntentLintMode = 'stage1',
): IntentViolation[] => {
  const violations: IntentViolation[] = [];
  const sections = parseSections(markdown);
  const selected = selectLanguage(markdown, sections);
  if (selected.mixed) {
    return [{ rule: 'mixed-language', message: rulesFor('en').messages.mixedLanguage() }];
  }
  const rules = selected.language!;
  const labels = rules.sections;
  const firstSection = markdown.search(/^##\s+.+?$/mu);
  lintHeader(firstSection === -1 ? markdown : markdown.slice(0, firstSection), rules, violations);
  const found = lintSections(
    sections,
    [labels.problem, labels.outcome, labels.boundaries, labels.success, labels.questions],
    rules,
    violations,
  );
  if (mode === 'stage1') {
    const success = found.get(labels.success);
    if (success !== undefined) lintMeasurements(success.body, rules, violations);
    const plan = findSection(sections, labels.plan);
    if (plan === undefined || plan.body.trim() === '') {
      violations.push({
        rule: 'empty-section',
        message: rules.messages.sectionMissing(labels.plan),
      });
    } else {
      lintPlanTable(plan.body, rules, violations);
    }
    const risks = findSection(sections, labels.risks);
    if (risks === undefined || risks.body.trim() === '') {
      violations.push({
        rule: 'empty-section',
        message: rules.messages.sectionMissing(labels.risks),
      });
    } else if (placeholderPattern.test(risks.body)) {
      violations.push({
        rule: 'placeholder',
        message: rules.messages.placeholderSection(labels.risks),
      });
    }
  }
  return violations;
};

const parseMode = (argv: string[]): IntentLintMode => {
  const flag = argv.indexOf('--mode');
  const raw = flag >= 0 ? argv[flag + 1] : undefined;
  const inline = argv.find((arg) => arg.startsWith('--mode='));
  const mode = inline !== undefined ? inline.slice('--mode='.length) : (raw ?? 'stage1');
  if (mode !== 'analysis' && mode !== 'stage1') {
    throw new Error(`Неизвестный режим: ${mode}. Допустимо --mode analysis|stage1.`);
  }
  return mode;
};

const invokedPath =
  process.argv[1] !== undefined ? pathToFileURL(resolve(process.argv[1])).href : undefined;
if (invokedPath === import.meta.url) {
  const file = process.argv[2];
  if (file === undefined || file.startsWith('--')) {
    throw new Error(
      'Использование: node --experimental-strip-types tools/intent-lint.ts <файл> [--mode analysis|stage1]',
    );
  }
  const mode = parseMode(process.argv.slice(2));
  const markdown = await readFile(resolve(file), 'utf8');
  const selection = selectLanguage(markdown, parseSections(markdown));
  const messages = selection.mixed ? rulesFor('en').messages : selection.language!.messages;
  const violations = lintIntent(markdown, mode);
  if (violations.length > 0) {
    for (const violation of violations) {
      process.stderr.write(`- [${violation.rule}] ${violation.message}\n`);
    }
    process.stderr.write(`${messages.summary(violations.length, mode)}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`${messages.success(mode)}\n`);
  }
}
