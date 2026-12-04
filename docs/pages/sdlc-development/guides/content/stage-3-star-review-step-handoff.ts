import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';
import { actions } from './stage-3-star-review-step-handoff-actions.ts';
import { advanced } from './stage-3-star-review-step-handoff-advanced.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Сохраните запрос и\u00a0передайте хранилище одним сообщением',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 152" role="img" aria-labelledby="r4save-t r4save-d" ><title id="r4save-t">Проверки, запрос и\u00a0одобрение людей</title><desc id="r4save-d">Готовая ветка проходит три проверки, открывается запрос в\u00a0выданную базу и\u00a0собирается одобрение по правилу приёмки. После принятия изменения передача — одно сообщение с\u00a0пятью полями.</desc><defs><marker id="r4save-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"/></marker><marker id="r4save-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker><marker id="r4save-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"/></marker><marker id="r4save-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"/></marker></defs><g><rect x="24" y="32" width="300" height="100" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="64" >Ветка готова</text><text class="course-figure__small" x="44" y="90" >Изменение и\u00a0таблица связей</text><text class="course-figure__small" x="44" y="112" >готовы к\u00a0запросу</text></g><path d="M324 82H400" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4save-arrow-green)"/><text class="course-figure__small" x="362" y="64" text-anchor="middle">проверки</text><g><rect x="400" y="32" width="360" height="100" rx="12" fill="#fff6e3" stroke="#a86716" stroke-width="1.5"/><text class="course-figure__title" x="420" y="64" >Три проверки пройдены</text><text class="course-figure__small" x="420" y="90" >строгая проверка изменения,</text><text class="course-figure__small" x="420" y="112" >проверка проекта и\u00a0разницы</text></g><path d="M760 82H836" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4save-arrow-green)"/><text class="course-figure__small" x="798" y="64" text-anchor="middle">запрос</text><g><rect x="836" y="32" width="340" height="100" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="856" y="64" >Запрос в\u00a0выданную базу</text><text class="course-figure__small" x="856" y="90" >одобрение людей,</text><text class="course-figure__small" x="856" y="112" >не общая ветка main</text></g></svg></div><figcaption>Учебная схема: проверки → запрос в\u00a0выданную базу → одобрение по правилу приёмки → принятое изменение.</figcaption></figure>',
    },
    actions,
    why: 'Код правится только в\u00a0отдельной копии сервиса после нового разрешения; папка <code>.workspace</code> остаётся только для чтения.',
    links: [
      [
        'Архитектура и\u00a0отдельный маршрут реализации',
        'https://github.com/apolenkov/ai-pdlc-learning-stage-4-requirements/blob/587bd5d20f517ca6083f9affc6acf33893796d25/docs/architecture/openspec-store-workset.md',
      ],
    ],
    gitNote: 'Для сообщения в Jira команда Git не нужна.',
    result:
      'Запрос использует выданную базу; во вкладках <strong>Commits</strong> (Коммиты) и <strong>Changes</strong> (Изменения) видна актуальная версия. После одобрения по правилу приёмки и\u00a0принятия запроса изменение принято. Разработчику доступны отчёт подготовки и\u00a0одно сообщение с\u00a0пятью полями; реализация не выполнялась.',
    trouble:
      'Если выбранное к\u00a0сохранению содержит снимки, код или секреты, основа запроса не совпадает с\u00a0выданной IMPORT_BASE_BRANCH либо номера версий расходятся, — остановитесь и\u00a0исправьте передачу вручную, без принудительной отправки. Не архивируйте изменения и\u00a0не выдавайте незавершённые задачи, проверку моделью или тесты-заглушки за реализацию и\u00a0одобрение.<details class="beginner-extra beginner-extra--secondary"><summary>Точные команды проверок · если нужны</summary><div class="beginner-extra__body"><ol><li>Проверьте изменение OpenSpec. В терминале:<pre><code>npm exec openspec -- validate limit-credit-amount --strict --store sdd-credit-calculator-product-meta</code></pre>Если форма верна, увидите две строки: <code>Using OpenSpec root: sdd-credit-calculator-product-meta (…)</code> и <code>Change &#39;limit-credit-amount&#39; is valid</code>.</li><li>Запустите проверку проекта. В терминале:<pre><code>npm run check</code></pre>Увидите успешный результат проверки.</li><li>Проверьте правки на ошибки формата. В терминале:<pre><code>git diff --check</code></pre>Увидите пустой вывод, если замечаний нет.</li></ol><p>Запускайте команды по шагам и сохраняйте настоящие коды завершения; не скрывайте ошибку фильтрующей командой.</p></div></details>',
    advanced,
    screenshots: [
      {
        src: 'assets/route-r4-vscode-staged-diff.jpg',
        previews: [
          {
            src: 'assets/route-r4-vscode-staged-diff-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r4-vscode-staged-diff-1152.webp',
            width: 1152,
          },
        ],
        width: 1152,
        height: 768,
        alt: 'Панель Source Control (Управление версиями) в\u00a0VS Code: в\u00a0разделе Staged Changes (Выбранные правки) один файл spec.md, справа открыта разница — уточнены два заголовка сценариев лимита суммы кредита; в\u00a0строке состояния — Not Committed Yet (Ещё не сохранено в\u00a0версии).',
        caption:
          'В\u00a0панели управления версиями откройте файл из Staged Changes (Выбранные правки) и\u00a0прочитайте разницу перед сохранением. На учебном снимке из временной рабочей копии подготовлен один spec.md; у\u00a0вас также должна быть таблица связей требований. Кадр не подтверждает сохранение версии, отправку, запрос или одобрение.',
      },
    ],
    example: {
      label: 'Сообщение модели перед сохранением версии',
      i18nPre: 'prompt',
      content:
        'В текущем requirements root проверь limit-credit-amount: strict OpenSpec validation с явным Store id sdd-credit-calculator-product-meta, проверку проекта и чистоту diff. Покажи отдельно команду, exit code и результат каждой проверки. При ошибке остановись; ничего не коммить, не отправляй, код и Apply не запускай.',
    },
    examples: [
      {
        label: 'Поля запроса на слияние',
        i18nPre: 'template',
        content:
          'source: course/<LOGIN>/stage-4-amount-limits\nbase: <IMPORT_BASE_BRANCH>\nслияние в общую main: нет\nПеренос в код (Apply): не выполнялся',
      },
    ],
    nextUse: { href: 'd1-delivery.html', label: 'Практикум разработки' },
  },
];
