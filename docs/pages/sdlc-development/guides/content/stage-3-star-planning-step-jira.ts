import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Откройте задачу шага\u00a05\u00a0«Контекст продукта» в\u00a0Jira',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 152" role="img" aria-labelledby="r4jira-t r4jira-d" ><title id="r4jira-t">Задача шага 5 связывает отчёт и\u00a0файл изменения</title><desc id="r4jira-d">В\u00a0Jira хранят ссылки на отчёт подготовки и\u00a0файл изменения; диапазон записан в\u00a0файле. Затем требование обсуждают с\u00a0моделью.</desc><defs><marker id="r4jira-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"/></marker><marker id="r4jira-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker><marker id="r4jira-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"/></marker><marker id="r4jira-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"/></marker></defs><g><rect x="24" y="32" width="300" height="100" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="64" >Отчёт подготовки</text><text class="course-figure__small" x="44" y="90" >база, версии,</text><text class="course-figure__small" x="44" y="112" >список изменений</text></g><path d="M324 82H404" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4jira-arrow-green)"/><text class="course-figure__small" x="364" y="64" text-anchor="middle">приложить</text><g><rect x="404" y="32" width="340" height="100" rx="12" fill="#fff6e3" stroke="#a86716" stroke-width="1.5"/><text class="course-figure__title" x="424" y="64" >Задача шага 5 в\u00a0Jira</text><text class="course-figure__small" x="424" y="90" >ссылка на файл изменения</text><text class="course-figure__small" x="424" y="112" >диапазон — только в\u00a0файле</text></g><path d="M744 82H824" fill="none" stroke="#3f6f88" stroke-width="2.5" marker-end="url(#r4jira-arrow-blue)"/><text class="course-figure__small" x="784" y="64" text-anchor="middle">дальше</text><g><rect x="824" y="32" width="352" height="100" rx="12" fill="#e4edf2" stroke="#3f6f88" stroke-width="1.5"/><text class="course-figure__title" x="844" y="64" >Назад к\u00a0модели</text><text class="course-figure__small" x="844" y="90" >обсудить требование</text><text class="course-figure__small" x="844" y="112" >по фактам отчёта</text></g></svg></div><figcaption>Учебная схема: отчёт → задача со ссылкой на файл изменения → обсуждение с\u00a0моделью.</figcaption></figure>',
    },
    actions: [
      'В\u00a0браузере откройте выданную лично вам задачу (Task) в\u00a0проекте вашей команды. Если её нет, создайте задачу с\u00a0согласованным родителем, названием «Ограничить допустимую сумму кредита в\u00a0учебном калькуляторе» и\u00a0назначьте её на себя (исполнитель — <code>Assignee</code>, ваша учётная запись): это ваша личная задача шага 5 курса. Форма создания задачи в\u00a0Jira (Create Issue): тип Task, заполните Summary (название) и\u00a0описание, Priority оставьте Medium; исполнитель (Assignee)\u00a0— вы.',
      'Приложите итоговый отчёт подготовки из <a href="#step-03">шага 3 «Подготовьте окружение навыком проекта»</a> или согласованную ссылку на него: он содержит проверку выданной базы, отдельные версии планирования и\u00a0сервиса, хранилище и\u00a0фактический список действующих изменений. Номера версий повторно в\u00a0Jira не переписывайте; секреты не прикладывайте. Снимки в\u00a0папке <code>.workspace</code> — только для чтения.',
      'Условие из блока ниже используйте как учебный запрос модели; диапазон храните в\u00a0файле изменения, а\u00a0в\u00a0Jira добавьте ссылку. Полный пример — комплект с\u00a0add-reset-and-years-term и\u00a0add-payment-summary: есть платёж, общая сумма и\u00a0переплата. Короткий маршрут — комплект без add-payment-summary: используйте только фактические поля и\u00a0сценарии.',
    ],
    links: [],
    result:
      'Диапазон записан только в\u00a0файле изменения. В\u00a0Jira — ссылка на этот файл и\u00a0отчёт подготовки; реализация не выполнялась.',
    trouble:
      'Если точная задача или родитель не выданы, сохраните данные для организатора и\u00a0не подставляйте случайный ключ. Не отмечайте будущие проверки или реализацию успешными.',
    advanced: null,
    example: {
      label: 'Учебный запрос модели',
      i18nPre: 'prompt',
      content:
        'Цель: в совмещённом учебном Store-примере ai-pdlc-learning-stage-4-requirements согласовать изменение limit-credit-amount без кода. Store id sdd-credit-calculator-product-meta — историческое имя выданного комплекта, не общая модель meta-repo + Store.\nДиапазон суммы: от 10 000 до 100 000 000 ₽ включительно; вне диапазона ошибка и очистка всех фактически существующих результатов. Для полного примера это платёж, общая сумма и переплата.\nВход: приложенный отчёт подготовки и выданная база; используйте только фактические действующие изменения (active Changes) из отчёта.\nВыход: ссылка на запрос на слияние (Merge Request, MR) для планирования (planning MR) в выданную базу. Перенос в код (Apply) не выполняется.',
    },
    examples: [
      {
        label: 'Описание Jira · замените подсказки своими ссылками',
        i18nPre: 'template',
        content:
          'Цель: согласовать изменение limit-credit-amount без реализации кода.\nТребования: <ссылка на файл в вашей ветке>.\nОтчёт подготовки: <ссылка на отчёт>.\nПосле создания запроса на слияние добавьте сюда его ссылку.',
      },
    ],
    nextUse: { href: '#step-06' },
    why: 'Задача связывает запрос и\u00a0рабочую версию требований. Диапазон хранится в\u00a0файле изменения, в\u00a0Jira — ссылка на этот источник и\u00a0его состояние.',
  },
];
