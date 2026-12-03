import { findTranslation, normalizeTranslationText, type TranslationDictionary } from './core.ts';

const PROTECTED_ELEMENTS = new Set(['code', 'pre', 'script', 'style', 'textarea']);
const TRANSLATABLE_ATTRIBUTES = [
  'alt',
  'aria-description',
  'aria-label',
  'content',
  'data-label',
  'placeholder',
  'title',
] as const;
type TranslationState = {
  text: WeakMap<Text, string>;
  literals: WeakMap<Element, string>;
  attributes: WeakMap<Element, Map<string, string>>;
  translateDynamicText?: DynamicTextTranslator;
};
export type DynamicTextTranslator = (value: string) => string | undefined;
export type RuntimeTranslationOptions = {
  locale?: string;
  translateDynamicText?: DynamicTextTranslator;
};
const COMMON_PAGE_TITLES = new Map(
  [
    ['Шаг 1 · Требования в Git', 'Step 1 · Requirements in Git'],
    ['Шаг 2 · Проверяем и согласуем требования', 'Step 2 · Review and agree on requirements'],
    ['Шаг 3 · Оформляем изменение в OpenSpec', 'Step 3 · Prepare a change in OpenSpec'],
    ['Шаг 4 · Как работает команда продукта', 'Step 4 · How the product team works'],
    ['Шаг 5 · Требования в контексте продукта', 'Step 5 · Requirements in the product context'],
    [
      'Шаг 6а · Начинаем требования для нового продукта',
      'Step 6a · Starting requirements for a new product',
    ],
    ['Шаг 6б · Описываем действующий продукт', 'Step 6b · Documenting an existing product'],
    [
      'Шаг 7 · Практика разработки по согласованным требованиям',
      'Step 7 · Implementing agreed requirements',
    ],
    [
      'Намерение и план · Шаг 1 · Проблема и эффект',
      'Intent and plan · Step 1 · Problem and outcome',
    ],
    [
      'Намерение и план · Шаг 2 · Границы и вопросы',
      'Intent and plan · Step 2 · Boundaries and questions',
    ],
    ['Намерение и план · Шаг 3 · План изменений', 'Intent and plan · Step 3 · Change plan'],
    [
      'Намерение и план · Шаг 4 · Проверка и одобрение',
      'Intent and plan · Step 4 · Review and approval',
    ],
  ].map(([source, target]) => [normalizeTranslationText(source!), target!]),
);

declare global {
  interface Window {
    courseEnglishDictionary?: TranslationDictionary;
  }
}

const translateDynamicText = (
  value: string,
  dictionary: TranslationDictionary,
): string | undefined => {
  const copyCommand = /^Скопировать: ([\s\S]*)$/u.exec(value);
  if (copyCommand) {
    const copyLabel = findTranslation('Скопировать', dictionary);
    const translatedLabel = findTranslation(copyCommand[1]!, dictionary);
    if (copyLabel === undefined) return undefined;
    return `${copyLabel}: ${translatedLabel ?? copyCommand[1]}`;
  }
  const pageTitle = /^(.*?)( · AI PDLC Learning)$/u.exec(value.trim());
  if (pageTitle) {
    const normalizedTitle = normalizeTranslationText(pageTitle[1]!);
    const translatedTitle =
      findTranslation(pageTitle[1]!, dictionary) ?? COMMON_PAGE_TITLES.get(normalizedTitle);
    if (translatedTitle !== undefined) return translatedTitle + pageTitle[2];
  }
  const match =
    /^На этом шаге вы провели (.+?), на всём маршруте — (.+?)\. Время хранится только в этом браузере и никуда не отправляется; считается, пока вкладка на экране\.$/u.exec(
      value.trim(),
    );
  if (!match) return undefined;
  const duration = (text: string): string =>
    text
      .replace(/меньше минуты/giu, 'under a minute')
      .replace(/≈\s*(\d+)\s*мин/giu, 'about $1 min');
  return `On this step, you spent ${duration(match[1]!)}; on the full route, ${duration(match[2]!)}. Time stays in this browser and is not sent anywhere; it counts while the tab is visible.`;
};

/**
 * Translate a marked prompt or template as one block. Page enhancements may split its text
 * into several nodes (for example, a span around `--`), so per-node lookup cannot find it.
 */
const translateLiteralBlock = (
  literal: Element,
  dictionary: TranslationDictionary,
  state: TranslationState,
): boolean => {
  const target = literal.matches('pre')
    ? (literal.querySelector(':scope > code') ?? literal)
    : literal;
  const text = target.textContent ?? '';
  if (state.literals.get(target) === text) return true;
  const translation = findTranslation(text, dictionary);
  if (translation === undefined || translation === text) return false;
  target.textContent = translation;
  state.literals.set(target, translation);
  return true;
};

const translateTextNode = (
  node: Text,
  dictionary: TranslationDictionary,
  state: TranslationState,
): void => {
  const parent = node.parentElement;
  if (!parent) return;
  const translatableLiteral = parent.closest(
    'pre[data-i18n-pre="prompt"], pre[data-i18n-pre="template"], code[data-i18n-inline="prompt"]',
  );
  const protectedAncestor = parent.closest([...PROTECTED_ELEMENTS].join(','));
  if (protectedAncestor && !translatableLiteral) return;
  if (translatableLiteral && translateLiteralBlock(translatableLiteral, dictionary, state)) return;
  if (state.text.get(node) === node.data) return;
  const translation =
    findTranslation(node.data, dictionary) ?? state.translateDynamicText?.(node.data);
  if (translation === undefined || translation === node.data) return;
  const leading = /^\s*/u.exec(node.data)?.[0] ?? '';
  const trailing = /\s*$/u.exec(node.data)?.[0] ?? '';
  node.data = leading + translation + trailing;
  state.text.set(node, node.data);
};

const translateElementAttributes = (
  element: Element,
  dictionary: TranslationDictionary,
  state: TranslationState,
): void => {
  const attributes: string[] = [...TRANSLATABLE_ATTRIBUTES];
  if (element instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(element.type)) {
    attributes.push('value');
  }
  for (const name of attributes) {
    const value = element.getAttribute(name);
    if (value === null) continue;
    if (state.attributes.get(element)?.get(name) === value) continue;
    const translation = findTranslation(value, dictionary) ?? state.translateDynamicText?.(value);
    if (translation !== undefined && translation !== value) {
      element.setAttribute(name, translation);
      let translatedValues = state.attributes.get(element);
      if (!translatedValues) {
        translatedValues = new Map();
        state.attributes.set(element, translatedValues);
      }
      translatedValues.set(name, translation);
    }
  }
};

const translateNode = (
  node: Node,
  dictionary: TranslationDictionary,
  state: TranslationState,
): void => {
  if (node instanceof Text) {
    translateTextNode(node, dictionary, state);
    return;
  }
  if (!(node instanceof Element)) return;
  const translatableLiteral = node.closest(
    'pre[data-i18n-pre="prompt"], pre[data-i18n-pre="template"], code[data-i18n-inline="prompt"]',
  );
  if (node.closest([...PROTECTED_ELEMENTS].join(',')) && !translatableLiteral) return;
  translateElementAttributes(node, dictionary, state);
  const walker = node.ownerDocument.createTreeWalker(
    node,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  // Collect first: translating a literal block replaces its text nodes, and a walker cannot
  // continue from a detached node.
  const descendants: Node[] = [];
  for (let next = walker.nextNode(); next; next = walker.nextNode()) descendants.push(next);
  for (const descendant of descendants) {
    if (descendant instanceof Text) translateTextNode(descendant, dictionary, state);
    else if (
      descendant instanceof Element &&
      (!descendant.closest([...PROTECTED_ELEMENTS].join(',')) ||
        descendant.matches(
          'pre[data-i18n-pre="prompt"], pre[data-i18n-pre="template"], code[data-i18n-inline="prompt"]',
        ))
    )
      translateElementAttributes(descendant, dictionary, state);
  }
};

/** Translate browser-rendered labels and keep later interactive UI in the selected language. */
export const installRuntimeTranslation = (
  dictionary?: TranslationDictionary,
  root: ParentNode = document,
  options: RuntimeTranslationOptions = {},
): MutationObserver | undefined => {
  const documentLocale =
    root instanceof Document ? root.documentElement.lang : root.ownerDocument?.documentElement.lang;
  const locale = options.locale ?? documentLocale ?? 'en';
  const translations =
    dictionary ?? (locale === 'en' ? (window.courseEnglishDictionary ?? {}) : {});
  if (documentLocale === 'ru' || locale === 'ru' || Object.keys(translations).length === 0)
    return undefined;
  const target = root instanceof Document ? root.documentElement : root;
  const dynamicText =
    options.translateDynamicText ??
    (locale === 'en' ? (value: string) => translateDynamicText(value, translations) : undefined);
  const state: TranslationState = {
    text: new WeakMap(),
    literals: new WeakMap(),
    attributes: new WeakMap(),
    ...(dynamicText ? { translateDynamicText: dynamicText } : {}),
  };
  translateNode(target, translations, state);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData' && record.target instanceof Text)
        translateTextNode(record.target, translations, state);
      for (const node of record.addedNodes) translateNode(node, translations, state);
      if (record.type === 'attributes' && record.target instanceof Element) {
        if (record.attributeName === 'data-i18n-pre' || record.attributeName === 'data-i18n-inline')
          translateNode(record.target, translations, state);
        else translateElementAttributes(record.target, translations, state);
      }
    }
  });
  observer.observe(target, {
    attributes: true,
    attributeFilter: [...TRANSLATABLE_ATTRIBUTES, 'value', 'data-i18n-pre', 'data-i18n-inline'],
    characterData: true,
    childList: true,
    subtree: true,
  });
  return observer;
};
