import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Создайте изменение лимита суммы',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 152" role="img" aria-labelledby="r4propose-t r4propose-d" ><title id="r4propose-t">Новое изменение зависит от всех активных</title><desc id="r4propose-d">По подтверждённому итогу создаётся изменение limit-credit-amount с\u00a0предложением, уточнёнными требованиями, черновиком устройства от модели для проверки архитектором и\u00a0задачами; таблица связей обновляется, исходные файлы не меняются.</desc><defs><marker id="r4propose-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"/></marker><marker id="r4propose-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker><marker id="r4propose-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"/></marker><marker id="r4propose-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"/></marker></defs><g><rect x="24" y="32" width="280" height="100" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="64" >Итог обсуждения</text><text class="course-figure__small" x="44" y="90" >что заменяем,</text><text class="course-figure__small" x="44" y="112" >какие поля чистим</text></g><path d="M304 82H380" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4propose-arrow-green)"/><text class="course-figure__small" x="342" y="64" text-anchor="middle">создать</text><g><rect x="380" y="32" width="450" height="100" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="400" y="64" >limit-credit-amount</text><text class="course-figure__small" x="400" y="90" >предложение, разница, задачи</text><text class="course-figure__small" x="400" y="112" >design.md проверяет архитектор</text></g><path d="M830 82H906" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4propose-arrow-green)"/><text class="course-figure__small" x="868" y="64" text-anchor="middle">связать</text><g><rect x="906" y="32" width="270" height="100" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="926" y="64" >Таблица связей</text><text class="course-figure__small" x="926" y="90" >все заголовки</text><text class="course-figure__small" x="926" y="112" >связаны</text></g></svg></div><figcaption>Учебная схема: подтверждённый итог → новое изменение → обновлённая таблица связей.</figcaption></figure>',
    },
    actions: [
      'В\u00a0той же сессии отправьте сообщение для черновика изменения (команда <code>Propose</code>).',
      'Прочитайте каждую строку созданных файлов: предложение, новые и\u00a0уточнённые требования, описание устройства решения и\u00a0задачи. Пишет design.md архитектор, черновик подготовила модель по команде аналитика; в шаге <a href="#step-09">«Независимая проверка моделью, затем люди»</a> ниже на этой странице его независимо проверит новая задача Kilo без истории черновика (или другая утверждённая модель), затем архитектор проверит его и\u00a0оставит комментарий.',
      'Обновите таблицу связей по фактическим источникам: каждому заголовку требования во всех полученных основных спецификациях и\u00a0действующих изменениях должна соответствовать строка с\u00a0источником, путём файла, номером и\u00a0статусом. Добавьте строки для нового изменения. Сохраните номер и\u00a0статус каждой унаследованной строки и\u00a0считайте их по файлам, а\u00a0не по фиксированному числу.',
      'Не запускайте перенос, архивацию и\u00a0синхронизацию; после создания переходите к\u00a0отдельной проверке моделью.',
    ],
    why: 'Изменение зависит от каждого фактического изменения и\u00a0заменяет только подтверждённые ожидания. Пишет design.md архитектор, черновик готовит модель по команде аналитика; независимая проверка в шаге <a href="#step-09">«Независимая проверка моделью, затем люди»</a> ниже на этой странице предшествует проверке архитектора.',
    links: [['Шаблон документов изменения', 'https://openspec.dev/docs/schemas/spec-driven']],
    result:
      'В\u00a0хранилище создано новое изменение limit-credit-amount с\u00a0полным пакетом по шаблону, зависимостью от всех фактических действующих изменений и\u00a0только подтверждёнными заменами и\u00a0полями; код не менялся.',
    trouble:
      'Если модель потеряла изменение, придумала отсутствующее изменение или поле, создала состояние общей главной ветки, изменила версию сервиса или предложила реализацию, остановитесь на этом шаге и\u00a0верните её к\u00a0подтверждённым итогам сверки и\u00a0обсуждения. Частичное новое изменение продолжайте, не дублируйте.',
    advanced:
      '<details class="beginner-extra"><summary>Продвинутый вариант · OpenCode · только личный компьютер</summary><div class="beginner-extra__body"><p>В продолженной сессии OpenCode из <a href="#step-03">шага 3 «Подготовьте окружение навыком проекта»</a> — та же папка требований, ветка <code>course/&lt;LOGIN&gt;/stage-4-amount-limits</code> — отправьте то же сообщение для создания черновика изменения без изменений, включая явный <code>--store sdd-credit-calculator-product-meta</code>. Результат и границы те же: новое изменение limit-credit-amount зависит от всех фактических действующих изменений, исходные изменения и код не меняются, версия сервиса сохраняется, перенос, архивация и синхронизация не выполняются — после создания структура проверяется и работа останавливается для проверки.</p></div></details>',
    screenshots: [
      {
        src: 'assets/route-r4-vscode-propose-result.png',
        previews: [
          {
            src: 'assets/route-r4-vscode-propose-result-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r4-vscode-propose-result-1200.webp',
            width: 1200,
          },
        ],
        width: 2880,
        height: 1800,
        alt: 'VS Code: в\u00a0тестовой копии требований открыт proposal.md нового изменения limit-credit-amount; рядом видны design.md, tasks.md и\u00a0spec.md.',
        caption:
          'Ожидаемые файлы изменения в\u00a0VS Code на одноразовой проверке. Замена 101 ₽ на 10 001 ₽ здесь — проверочное допущение, не согласованное решение; снимок не подтверждает запрос или одобрение.',
      },
    ],
    example: {
      label: 'Сообщение пользователя в\u00a0Kilo',
      i18nPre: 'prompt',
      content:
        'Используй OpenSpec Propose для нового limit-credit-amount в Store sdd-credit-calculator-product-meta с явным --store и проверенным root. Создай proposal, описания изменений требований (delta specs), design и tasks по подтверждённому grill.\nПрочитай каждый фактический imports.activeChanges из docs/course/planning-provenance.json; новый Change зависит от всех них. Папка openspec/specs может быть пустой — так и должно быть до архива принятого изменения: главную спецификацию туда соберёт openspec archive; исходное состояние в openspec/specs не создавай и не выдумывай.\nДиапазон 10 000–100 000 000 ₽ включительно; вне его очищаются только подтверждённые grill фактически существующие результаты. Замени новым описанием изменения (delta) ровно найденные конфликтующие ожидания, сохрани исходные Changes неизменными и не добавляй отсутствующие поля или Changes. Для полного примера это два ожидания 101 ₽ и пример 10 001 ₽ / 0% / 2 месяца → платёж 5 001 ₽, общая сумма 10 001 ₽, переплата 0 ₽; в коротком маршруте используй фактический более узкий договор.\nОбнови трассировку, оставь незавершёнными все задачи реализации. Не меняй код и закреплённую версию сервиса и не выполняй Apply, archive или sync. Провалидируй структуру и остановись для review.',
    },
    nextUse: { href: '#step-09' },
  },
];
