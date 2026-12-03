import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Обсудите требование с\u00a0моделью вопросами',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 152" role="img" aria-labelledby="r4grill-t r4grill-d" ><title id="r4grill-t">Вопросы модели и\u00a0подтверждённый список</title><desc id="r4grill-d">Замысел 2 обсуждают вопросами с\u00a0моделью: модель спрашивает по фактам, человек отвечает; итог — подтверждённый список заменяемых ожиданий.</desc><defs><marker id="r4grill-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"/></marker><marker id="r4grill-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker><marker id="r4grill-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"/></marker><marker id="r4grill-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"/></marker></defs><g><rect x="24" y="32" width="300" height="100" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="64" >Замысел 2</text><text class="course-figure__small" x="44" y="90" >лимит суммы из системы банка</text><text class="course-figure__small" x="44" y="112" >признак архитектора</text></g><path d="M324 82H404" fill="none" stroke="#3f6f88" stroke-width="2.5" marker-end="url(#r4grill-arrow-blue)"/><text class="course-figure__small" x="364" y="64" text-anchor="middle">вопросы</text><g><rect x="404" y="32" width="340" height="100" rx="12" fill="#e4edf2" stroke="#3f6f88" stroke-width="1.5"/><text class="course-figure__title" x="424" y="64" >Модель спрашивает</text><text class="course-figure__small" x="424" y="90" >по итогам сверки</text><text class="course-figure__small" x="424" y="112" >не больше 5 вопросов</text></g><path d="M744 82H824" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4grill-arrow-green)"/><text class="course-figure__small" x="784" y="64" text-anchor="middle">ответы</text><g><rect x="824" y="32" width="352" height="100" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="844" y="64" >Список подтверждён</text><text class="course-figure__small" x="844" y="90" >что заменяем</text><text class="course-figure__small" x="844" y="112" >новой разницей</text></g></svg></div><figcaption>Учебная схема: замысел → вопросы модели → подтверждённый список замен.</figcaption></figure>',
    },
    actions: [
      'В\u00a0текущей сессии модели отправьте два коротких сообщения ниже, дождавшись ответа на первое: сначала сверку по файлам без правок, затем обсуждение вопросами — готовый навык обсуждения вопросами из папки проекта (<code>grill-with-docs</code>) — по подтверждённым фактам.',
      'Обязательно прочитайте фактический состав и\u00a0найдите каждое старое успешное ожидание с\u00a0суммой ниже нового минимума, а\u00a0также все реально существующие поля результата.',
      'В\u00a0полном примере подтвердите условия упражнения: границы включены; дробные суммы допустимы; ошибка очищает платёж, общую сумму и\u00a0переплату. Два ожидания для 101\u00a0₽ заменяются новыми для 10\u00a0001\u00a0₽ / 0% / 2 месяца: платёж 5\u00a0001\u00a0₽, общая сумма 10\u00a0001\u00a0₽, переплата 0\u00a0₽.',
      'В\u00a0коротком маршруте не придумывайте add-payment-summary, второе ожидание 101 ₽, общую сумму или переплату. Зафиксируйте фактическое число конфликтов и\u00a0полей, согласуйте замену только затронутых ожиданий допустимым примером и\u00a0сохраните все незатронутые сценарии.',
      'Модель сводит ответы в\u00a0решения; подтвердите итог и\u00a0список открытых вопросов, затем решите, осталась ли развилка для следующего шага. Без вашего подтверждения решения нет.',
    ],
    why: 'Подтвердите условия упражнения после сверки файлов. Пишет design.md архитектор, черновик готовит модель; в шаге <a href="#step-09">«Независимая проверка моделью, затем люди»</a> ниже на этой странице его независимо проверит новая задача Kilo без истории черновика (или другая утверждённая модель), затем архитектор проверит связь с\u00a0банком и\u00a0оставит комментарий.',
    links: [],
    result:
      'Сверка файлов получена со ссылками: хранилище, действующие изменения, поля результата и\u00a0успешные ожидания ниже 10\u00a0000\u00a0₽. Вы подтвердили условия упражнения и\u00a0список замен: в\u00a0полном примере затронуты два ожидания. Исходные файлы сохранены.',
    trouble:
      'Это учебное упражнение: ответ от лица условного аналитика давайте только с\u00a0пометкой «учебное допущение». Для принятия нужно одобрение по правилу приёмки. Исходные изменения не правьте и\u00a0не удаляйте. Если модель меняет документы, удаляет старые сценарии, придумывает отсутствующее поле или изменение либо считает сумму как округлённый платёж × срок, остановите её. Сейчас нужны вопросы и\u00a0подтверждённое решение. Если Kilo оборвался по длине ответа или не вернул пригодный для следующего шага результат, шаг считается незавершённым: не переходите к\u00a0разбору с\u00a0моделью или созданию изменения. Сохраните видимую ошибку и\u00a0название модели и\u00a0обратитесь к\u00a0организатору; лимит самостоятельно не повышайте.',
    advanced:
      '<details class="beginner-extra"><summary>Продвинутый вариант · OpenCode · только личный компьютер</summary><div class="beginner-extra__body"><p>Если Kilo недоступен, продолжите работу в сессии OpenCode из <a href="#step-03">шага 3 «Подготовьте окружение навыком проекта»</a> — в той же папке требований на ветке <code>course/&lt;LOGIN&gt;/stage-4-amount-limits</code> — и отправьте те же два сообщения по одному, дождавшись ответа на первое. Ограничения те же: сверка без правок, не более 5 вопросов и 3 рекомендаций; файлы и изменения не меняются, решения и открытые вопросы ждут вашего подтверждения.</p></div></details>',
    screenshots: [
      {
        src: 'assets/route-r4-kilo-grill-result-current.jpg',
        previews: [
          {
            src: 'assets/route-r4-kilo-grill-result-current-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r4-kilo-grill-result-current-1146.webp',
            width: 1146,
          },
        ],
        width: 1146,
        height: 603,
        alt: 'Панель Kilo в\u00a0VS Code: ответ модели с\u00a0вопросами по изменению limit-credit-amount с\u00a0исправленным подсчётом сценариев.',
        caption:
          'Реальный кадр разговора с\u00a0моделью по вопросам об учебном изменении limit-credit-amount, снятый во временной рабочей копии: показан исправленный подсчёт сценариев, модель сообщает об отсутствии нерешённых вопросов. Пересчитайте сценарии по своим файлам и\u00a0подтвердите условия упражнения. Кадр не подтверждает новых решений, изменённых файлов или одобрения людей.',
      },
    ],
    example: {
      label: 'Сообщение 1 в\u00a0Kilo · сверка без правок',
      i18nPre: 'prompt',
      content:
        'Проверь Store id/root и прочитай CONTEXT.md, product.yaml, services.lock.yaml, docs/course/planning-provenance.json, все imports.activeChanges и docs/course/requirements-traceability.md. Файлы .workspace/planning/stage-3 и .workspace/services/credit-calculator читай только как контекст: оба снимка (snapshot) только для чтения, требования можно менять лишь в openspec/ корня requirements checkout, SHA планирования не подменяй закреплённую версию сервиса.\nКоротко ответь со ссылками на файлы: текущий Store, реальные active Changes, фактически существующие поля результата и каждое успешное ожидание с суммой ниже 10 000 ₽. Только опись, только чтение (опись найденного) — ничего не меняй и не создавай Change.',
    },
    examples: [
      {
        label: 'Сообщение 2 в\u00a0Kilo · обсуждение вопросами',
        i18nPre: 'prompt',
        content:
          'Используй original project skill grill-with-docs по подтверждённым фактам инвентаризации. Обсудим limit-credit-amount: сумма от 10 000 до 100 000 000 ₽ включительно; вне диапазона ошибка и «—» во всех фактически существующих результатах.\nУточни включённые границы, соседние значения, дробные суммы и reset/switch/error recovery. Спроси, какие фактически найденные конфликтующие ожидания заменяем новым описанием изменения (delta); исходные Changes остаются неизменными. Для полного примера ожидаются два сценария 101 ₽ и три поля результата; если add-payment-summary отсутствует, не придумывай второй конфликт, общую сумму или переплату.\nНе более 5 вопросов и не более 3 рекомендаций. Не придумывай ответы, не меняй файлы и не создавай Change — дождись моих ответов, затем перечисли решения и открытые вопросы и жди моего подтверждения.',
      },
    ],
    nextUse: { href: '#step-07' },
  },
];
