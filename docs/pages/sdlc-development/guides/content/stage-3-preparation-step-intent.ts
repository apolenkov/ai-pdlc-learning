import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Откройте замысел и\u00a0задачу шага 3 курса',
    why: 'Один замысел сохраняет смысл запроса во всём маршруте. Проверенные требования шага 2 курса — исходная версия, которую нужно перенести без потерь.',
    actions: [
      'Прочитайте свой замысел и\u00a0принятый результат шага 2 курса. Назовите часть про срок в\u00a0годах и\u00a0источник ответа; не создавайте новый замысел ради перехода к шагу 3 курса.',
      'В\u00a0браузере откройте выданную лично вам задачу в\u00a0проекте вашей команды. Если её нет, создайте задачу с\u00a0согласованным родителем, названием «Перенести спецификацию в\u00a0OpenSpec и\u00a0добавить срок в\u00a0годах» и\u00a0укажите себя исполнителем. Форма создания задачи в\u00a0Jira (Create Issue): тип Task, заполните Summary (название) и\u00a0описание, Priority оставьте Medium; исполнитель (Assignee)\u00a0— вы.',
      'В\u00a0Jira храните статус, обсуждение и\u00a0ссылку на изменение. Пока оставьте ссылку на принятый запрос шага 2 курса; после создания запроса шага 3 курса замените её одной ссылкой на запрос на слияние (Merge Request, MR).',
      'Проверьте вход и\u00a0откройте в\u00a0VS Code прежнюю рабочую копию шагов 1–2 курса — папку репозитория на вашем компьютере.',
    ],
    result:
      'Jira связывает принятый результат шага 2 курса с\u00a0результатом шага 3 курса: требованиями и\u00a0планом без реализации.',
    links: [],
    trouble:
      'Если задача или родитель не определены, сохраните ссылку и\u00a0ветку для организатора; не подставляйте случайный Jira-ключ и\u00a0не объявляйте будущую функцию реализованной.',
    advanced: null,
    example: {
      label: 'Связь с\u00a0задачей Jira',
      content:
        'Jira: одна ссылка на запрос с add-reset-and-years-term.\nВ proposal.md: замысел 1, принятый запрос шага 2, ветка course/your_login/stage-2-reset.\nВыход: proposal.md, разница требований, tasks.md и таблица связей; design.md по признакам.\nКод не меняется, реализация не запускается.',
      i18nPre: 'template',
    },
    figure: {
      html: '<figure class="course-figure course-figure--wide"><svg viewBox="0 0 1200 132" role="img" aria-labelledby="r3-input-title r3-input-desc"><title id="r3-input-title">Вход в шаг 3: замысел и\u00a0проверенный результат шага 2</title><desc id="r3-input-desc">Принятые требования и\u00a0тот же замысел становятся источниками комплекта OpenSpec.</desc><g><rect x="12" y="18" width="280.5" height="96" rx="12" fill="#fffdf8" stroke="#216650"/><text x="24" y="48" class="course-figure__title" style="font-size:18px">Замысел</text><text x="24" y="78" class="course-figure__small">согласованный смысл</text></g><path d="M295.5 64h12m-5-5 5 5-5 5" stroke="#216650" fill="none"/><g><rect x="310.5" y="18" width="280.5" height="96" rx="12" fill="#fffdf8" stroke="#216650"/><text x="322.5" y="48" class="course-figure__title" style="font-size:18px">Шаг 2</text><text x="322.5" y="78" class="course-figure__small">восемь сценариев</text></g><path d="M594 64h12m-5-5 5 5-5 5" stroke="#216650" fill="none"/><g><rect x="609" y="18" width="280.5" height="96" rx="12" fill="#fffdf8" stroke="#216650"/><text x="621" y="48" class="course-figure__title" style="font-size:18px">Шаг 3</text><text x="621" y="78" class="course-figure__small">перенос и\u00a0срок в\u00a0годах</text></g><path d="M892.5 64h12m-5-5 5 5-5 5" stroke="#216650" fill="none"/><g><rect x="907.5" y="18" width="280.5" height="96" rx="12" fill="#fffdf8" stroke="#216650"/><text x="919.5" y="48" class="course-figure__title" style="font-size:18px">Передача</text><text x="919.5" y="78" class="course-figure__small">источники и\u00a0версия</text></g></svg><figcaption>Принятые требования и\u00a0тот же замысел становятся источниками комплекта OpenSpec.</figcaption></figure>',
    },
    nextUse: { href: '#step-02' },
  },
];
