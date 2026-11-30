import { archiveStep } from './stage-delivery-archive.ts';
import { courseStepLabel } from './references.ts';
import courseNames from '../../course-names.json' with { type: 'json' };
import type { LearnerGuide } from '../../../../../scripts/learner-guide-types.ts';

import { steps as entrySteps } from './stage-delivery-step-entry.ts';
import { steps as preparationSteps } from './stage-delivery-step-preparation.ts';
import { steps as modelCodeSteps } from './stage-delivery-step-model-code.ts';
import { steps as modelReviewSteps } from './stage-delivery-step-model-review.ts';
import { steps as peopleReviewSteps } from './stage-delivery-step-people-review.ts';
import { steps as mergeSteps } from './stage-delivery-step-merge.ts';

export const stage: LearnerGuide = {
  title: courseNames.guides['delivery'].title,
  rationale:
    '<p>Проблема: разработчик получал требования пересказом, во вложении к задаче или в старом документе Word и не знал наверняка, что согласовано. Цель: брать принятое изменение из Git и OpenSpec и вести реализацию по его списку задач. Одни и те же файлы читают люди и модель, поэтому результат проверяют по согласованным требованиям, а архив обновляет главную спецификацию.</p>',
  summary:
    'Вход — принятое изменение limit-credit-amount из шага\u00a05\u00a0«Контекст продукта» или комплект организатора. Разработчик ведёт реализацию и\u00a0проверку кода, аналитик подтверждает сценарии. Это этап разработки и\u00a0отдельный практикум после курса анализа.',
  output:
    'Код и\u00a0тесты слиты в\u00a0main форка кода; принятое изменение, проверенные статусы выполнения в tasks.md и\u00a0архив — в\u00a0main форка требований. Архив обновил главную спецификацию credit-calculator.',
  check: [
    'Код и\u00a0тесты слиты в\u00a0main форка кода, локальные и\u00a0удалённые SHA совпадают?',
    'Каждый итоговый сценарий связан с\u00a0фактической проверкой; разработчик и\u00a0аналитик подтвердили результат?',
    'Статусы задач в tasks.md подтверждены проверками и\u00a0слиты в\u00a0main форка требований?',
    'Архив обновил openspec/specs/credit-calculator/spec.md и\u00a0сохранил изменение в\u00a0openspec/changes/archive/?',
    'Главная спецификация совпала с\u00a0принятым изменением, upstream main и\u00a0закреплённая версия сервиса сохранены?',
  ],
  roles: [
    'Разработчик — ведёт код, ревью, проверки, коммиты, запросы на слияние (Merge Request, MR) и\u00a0архив.',
    'Аналитик — отвечает на вопросы о\u00a0смысле сценариев, проверяет поведение и\u00a0сверяет главную спецификацию.',
    'Инженер качества (QA) — принимает решение по тестированию.',
    'Техлид — принимает MR.',
    'Вместе — подтверждают доказательства перед слиянием; одобрение анализа уже получено на\u00a0шаге 5 курса.',
    'Модель — пишет код; другая модель проверяет его в\u00a0новой задаче только для чтения. Модель одобрение не даёт.',
  ],
  tools: ['VS Code', 'Kilo Code', 'корпоративная модель', 'Git', 'OpenSpec'],
  corporate:
    'Работайте в\u00a0личных форках требований и\u00a0кода. Origin кода указывает на upstream, для отправки используется remote fork. Проверки форка локальные.',
  workaround: `Если принятое изменение шага\u00a0${courseStepLabel('5')} ещё не готово, получите у\u00a0организатора проверенный комплект и\u00a0его принятый SHA. Без разрешённого охвата и\u00a0подтверждённого Store реализация ожидает.`,
  next: null,
  steps: [
    ...entrySteps,
    ...preparationSteps,
    ...modelCodeSteps,
    ...modelReviewSteps,
    ...peopleReviewSteps,
    ...mergeSteps,
    archiveStep,
  ],
  learning: [
    'Реализовать принятый объём и\u00a0подтвердить сценарии.',
    'Согласовать код и\u00a0требования по точным версиям.',
    'Обновить спецификацию после проверенной реализации.',
  ],
  application:
    'Реализуйте изменение по принятым требованиям: код, проверка сценариев, обновление главной спецификации. Завершение анализа само по себе не означает выполненный код.',
};
