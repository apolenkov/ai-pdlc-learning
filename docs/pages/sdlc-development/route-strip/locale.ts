import { findTranslation } from '../../../../scripts/i18n/core.ts';
import { minutes, routeLabel, type RouteStep } from './model.ts';

declare global {
  interface Window {
    courseEnglishDictionary?: Readonly<Record<string, string>>;
  }
}

export const englishRoute = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.lang === 'en';

const builtIn = new Map([
  ['Подготовка', 'Preparation'],
  ['Практика', 'Practice'],
  ['Разработка', 'Development'],
  ['Курс анализа', 'Analysis course'],
  ['Намерение и план', 'Intent and plan'],
  ['Подготовка ·', 'Preparation ·'],
  ['пройден', 'passed'],
  ['вы смотрите', 'you are here'],
  ['самопроверка пройдена', 'self-check complete'],
  ['Маршрут курса', 'Course route'],
  ['Путь по сайту', 'Breadcrumbs'],
  ['Назад', 'Back'],
  ['Вперёд', 'Next'],
  ['Продолжить:', 'Continue:'],
  ['Начните:', 'Start:'],
  ['весь маршрут', 'the full route'],
  ['роликов', 'videos'],
  ['осталось', 'remaining'],
  ['пройдено', 'completed'],
  ['Зачем меняем процесс', 'Why we are changing the process'],
  ['Markdown, Git, GitLab', 'Markdown, Git, GitLab'],
  ['SDD и OpenSpec', 'SDD and OpenSpec'],
  ['Мета‑репозиторий', 'Product metarepository'],
  ['Требования в Git', 'Requirements in Git'],
  ['Проверяем и согласуем', 'Review and agree on requirements'],
  ['Изменение в OpenSpec', 'Change with OpenSpec'],
  ['Команда продукта', 'Product team'],
  ['Контекст продукта', 'Product context'],
  ['Практикум разработки', 'Development workshop'],
  ['Начинаем требования для нового продукта', 'Starting requirements for a new product'],
  ['Описываем действующий продукт', 'Documenting an existing product'],
  ['Проблема и эффект', 'Problem and outcome'],
  ['Границы и вопросы', 'Boundaries and questions'],
  ['План изменений', 'Change plan'],
  ['Проверка и одобрение', 'Review and approval'],
]);

export const routeText = (value: string): string => {
  if (!englishRoute()) return value;
  return (
    findTranslation(value, window.courseEnglishDictionary ?? {}) ?? builtIn.get(value) ?? value
  );
};

export const routeGroup = (value: string): string => routeText(value);
export const routeNumber = (value: string): string =>
  englishRoute() ? value.replaceAll('а', 'a').replaceAll('б', 'b') : value;

export const routeStepLabel = (
  step: { number: string; title: string; course?: string },
  short = false,
): string => {
  if (!englishRoute()) return '';
  const title = routeText(step.title);
  if (step.course === 'intent' && step.number)
    return `Intent and plan · Step ${routeNumber(step.number)} · ${title}`;
  return `${step.number ? `${short ? '' : 'Step '}${routeNumber(step.number)}` : 'Preparation'} · ${title}`;
};

export const routeLabelFor = (step: RouteStep, short = false): string =>
  englishRoute() ? routeStepLabel(step, short) : routeLabel(step, short);
export const routeCheckedLabel = (): string => routeText('самопроверка пройдена');
export const routeSpokenLabel = (state: 'passed' | 'current' | 'ahead'): string =>
  englishRoute()
    ? ({ passed: 'passed', current: 'you are here', ahead: '' } as const)[state]
    : ({ passed: 'пройден', current: 'вы смотрите', ahead: '' } as const)[state];
export const routeMinutes = (seconds: number): string =>
  englishRoute() ? `≈ ${Math.ceil(seconds / 60)} min` : minutes(seconds);
