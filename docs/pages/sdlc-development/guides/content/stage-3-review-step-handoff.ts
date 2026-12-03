import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';
import { courseStepLabel } from './references.ts';
import courseNames from '../../course-names.json' with { type: 'json' };
import { model } from './stage-3-review-step-handoff-model.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Зафиксируйте передачу в шаг\u00a05\u00a0«Контекст продукта»',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — учебный образец</h4><p>Состояние main и фактический состав будущего изменения уже записаны в <code>requirements-traceability.md</code> до ревью. После принятия добавьте подтверждение и ссылку на принятую версию только в комментарий Jira/MR; таблицу не меняйте и не приписывайте перенос 8/8.</p>',
    actions: [
      'В VS Code: после Merge оставайтесь на проверенной исходной ветке шага 3 и проверьте пустой Source Control. В терминале:<pre><code>git status --short --branch</code></pre>Ожидается имя <code>course/your_login/stage-3-reset-years</code> и отсутствие строк файлов. При неизвестных изменениях передачу остановите.',
      'В GitLab: откройте принятый MR, проверьте последний рассмотренный коммит во вкладке Commits и скопируйте ссылку на него. В комментарий к своей задаче шага 3 в Jira запишите ссылку на принятый запрос, ссылку на принятую версию, одобрение последней версии по правилу приёмки и отсутствие локальных изменений. Идентификатор версии доступен по ссылке на коммит; точная диагностика — в помощи. После принятия документы этой ревизии не меняйте.',
      'В Jira: Для шага 5 «Контекст продукта» передайте организатору репозиторий, принятый запрос с документами планирования, личную ветку, фактические главные спецификации (допустим пустой набор), все активные изменения и таблицу связей для шага 5. Состав уже сохранён до ревью: для основного маршрута 7 требований, 23 сценария, 12 незавершённых задач и перенос 8/8. Новую запись в файл после Merge не добавляйте.',
    ],
    why: `Организатор готовит отдельную публикуемую основу шага\u00a0${courseStepLabel('5')} из принятого запроса; предыдущая ветка остаётся в\u00a0истории. Передайте также <code>add-payment-summary</code>, если выполнили необязательное упражнение с\u00a0моделью.`,
    model,
    gitNote: 'Для передачи ссылок в Jira команда Git не нужна.',
    result:
      'Есть проверяемый источник планирования для шага 5 курса; все активные изменения и\u00a0незавершённые задачи сохранены. Планирование не выдано за реализацию.',
    links: [],
    trouble:
      'Если запрос на слияние, отсутствие изменений в\u00a0Source Control или набор изменений не подтверждены, передача останавливается. При отсутствии одобрения приёмка ожидается: сначала завершите <a href="#step-08">шаг 8</a>. Не архивируйте невыполненное изменение, файл в <code>openspec/specs/</code> вручную не заводите — его соберёт <code>openspec archive</code> из принятого изменения, и не подменяйте результат планирования версией сервиса.',
    advanced:
      '<p>Если организатор запросил точную сохранённую версию шага 3, проверьте её на личной исходной ветке. Ссылки на принятый MR и рассмотренный коммит берите в GitLab; SHA — полный идентификатор версии — записывайте только в комментарий Jira/MR, не в принятую таблицу.</p><ol><li>В VS Code: проверьте ветку и пустой Source Control. В терминале:<pre><code>git status --short --branch</code></pre>Ожидается <code>course/your_login/stage-3-reset-years</code> без строк файлов.</li><li>В VS Code: откройте последний коммит в истории. Точнее В терминале:<pre><code>git rev-parse HEAD</code></pre>Сверьте полный идентификатор с последним рассмотренным коммитом MR. При расхождении локальную версию не выдавайте за принятую.</li><li>В GitLab: скопируйте ссылку на принятый MR и его рассмотренный коммит. В Jira добавьте комментарий: <code>Источник планирования: &lt;РЕПОЗИТОРИЙ&gt; @ &lt;ПОЛНЫЙ_ИДЕНТИФИКАТОР&gt;; принятие: &lt;MR&gt;; локальных изменений нет</code>. Документы принятой версии остаются неизменными.</li></ol>',
    example: {
      label: 'Пакет передачи',
      i18nPre: 'template',
      content:
        'Режим входа: основной маршрут или вход с\u00a0учебного образца с шага 3 курса.\nИсточник планирования: <ССЫЛКА_НА_РЕПОЗИТОРИЙ>, запрос <ССЫЛКА_НА_ЗАПРОС_ШАГА_3> на личной ветке course/your_login/stage-3-reset-years.\nГлавные спецификации: фактический набор, может быть пустым.\nАктивные изменения: add-reset-and-years-term и все последующие фактические изменения.\nНа последней версии: одно одобрение владельца продукта и комментарии аналитика и техлида; комментарий архитектора — по признакам или при споре. При отсутствии одобрения — приёмка ожидается.\nРеализация по задачам: не выполнялась.',
    },
    figure: {
      html: `<figure class="course-figure course-figure--wide course-figure--process"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 202" role="img" aria-labelledby="r3-handoff-t r3-handoff-d"><title id="r3-handoff-t">Передача сохраняет всю спецификацию</title><desc id="r3-handoff-d">Ученик передаёт принятую версию планирования с\u00a0происхождением, набором главных спецификаций и\u00a0всеми активными изменениями; организатор готовит основу шага 5.</desc><defs><marker id="r3-handoff-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker></defs><g><rect x="24" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="56">Источник планирования</text><text class="course-figure__small" x="44" y="86">Репозиторий и\u00a0принятый запрос.</text><text class="course-figure__small" x="44" y="110">Одобрение по правилу приёмки.</text><text class="course-figure__small" x="44" y="134">7 / 23 / 12 и\u00a0перенос 8/8 —</text><text class="course-figure__small" x="44" y="158">только для основного маршрута.</text></g><path d="M360 115H432" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-handoff-arrow)"/><g><rect x="432" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="452" y="56">Передайте все файлы</text><text class="course-figure__small" x="452" y="86">Все главные спецификации.</text><text class="course-figure__small" x="452" y="110">Все активные изменения.</text><text class="course-figure__small" x="452" y="134">Все открытые задачи.</text><text class="course-figure__small" x="452" y="158">Итоги платежей — если добавлены.</text></g><path d="M768 115H840" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-handoff-arrow)"/><g><rect x="840" y="24" width="336" height="158" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="860" y="56">Далее — шаг 5</text><text class="course-figure__small" x="860" y="86">Организатор готовит шаг 5.</text><text class="course-figure__small" x="860" y="110">limit-credit-amount · ${courseNames.guides['3-star'].short}</text><text class="course-figure__small" x="860" y="134">Предыдущие папки сохраняются.</text><text class="course-figure__small" x="860" y="158">Новое изменение — на шаге 5.</text></g></svg></div><figcaption>Без одобрения владельца продукта и обязательных комментариев приёмка ожидается. Планирование не выдают за реализацию.</figcaption></figure>`,
    },
    nextUse: { href: 's4-team.html', label: 'Команда продукта' },
  },
];
