import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Проверьте выбранные правки и\u00a0сохраните версию',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — учебный образец</h4><p>До Commit и ревью запишите в таблицу связей фактическое состояние main учебного образца и состав будущего изменения, без ложного 8/8. Затем выполните те же пары UI/терминал основного порядка: выберите документы, прочитайте staged diff, проверьте форму и сохраните версию. Пункт удаления specification.md относится только к основному пути; число незавершённых задач считайте по своим файлам, не подгоняйте под 12.</p>',
    actions: [
      'В VS Code: до сохранения версии и ревью заполните <code>docs/course/requirements-traceability.md</code>: личная ветка, источники и связи требований, фактические главные спецификации и все активные изменения. Для основного маршрута запишите 7 требований, 23 сценария, 12 незавершённых задач и перенос 8/8. Факт принятия и идентификатор принятой версии появятся после ревью только в Jira/MR, не в этой таблице.',
      'В VS Code: в Source Control выберите документы через <strong>Stage Changes</strong>: раздел шага 3 в AGENTS.md, README.md, таблицу связей и прочие docs/course, настройки и каталог openspec. Не выбирайте код, кеш, секреты, настройки входа или провайдера. В терминале:<pre><code>git add AGENTS.md README.md docs/course openspec</code></pre>Документы появятся в Staged Changes.',
      'В VS Code: если существует обновлённый ai/request.md, выберите и его. В терминале:<pre><code>if [ -f ai/request.md ]; then git add -- ai/request.md; fi</code></pre>Выбран существующий файл запроса; при его отсутствии ничего не меняется.',
      'В VS Code: если на личном компьютере инициализировали OpenCode, выберите фактически созданный .opencode/. В терминале:<pre><code>if [ -d .opencode ]; then git add -- .opencode; fi</code></pre>При отсутствии каталога ничего не меняется; .kilo/skills уже входят в рабочую копию.',
      'В VS Code: на основном пути убедитесь, что удаление specification.md уже находится в Staged Changes после предыдущего шага; в варианте Б пункт пропустите. В терминале:<pre><code>git diff --cached --name-status -- specification.md</code></pre>Ожидается строка с D и specification.md. Если её нет, вернитесь к проверке переноса и удалению файла на предыдущем шаге.',
      'В VS Code: просмотрите ошибки пробелов выбранных правок. Точнее В терминале:<pre><code>git diff --cached --check</code></pre>Ожидается пустой вывод; при сообщениях исправьте причину и повторите выбор файлов.',
      'В VS Code: прочитайте каждый файл в <strong>Staged Changes</strong>. В терминале:<pre><code>git diff --cached</code></pre>Видны только документы планирования, включая состав и связи до ревью. Код не меняется. Все 12 задач реализации остаются незавершёнными на основном маршруте.',
      'Во встроенном терминале проверьте форму изменения:<pre><code>openspec validate add-reset-and-years-term --strict</code></pre>Ожидается <code>Change &#39;add-reset-and-years-term&#39; is valid</code>; при ошибке сначала исправьте её.',
      'В VS Code: нажмите <strong>Commit</strong> с пояснением <code>docs: описать сброс и срок в годах</code>. В терминале:<pre><code>git commit -m &quot;docs: описать сброс и срок в годах&quot;</code></pre>Сохранена одна проверенная версия документов.',
      'В VS Code: проверьте состав коммита в истории. В терминале:<pre><code>git show --stat --oneline HEAD</code></pre>В версии только ожидаемые документы и удаление specification.md на основном пути.',
      'В VS Code: проверьте пустой Source Control. В терминале:<pre><code>git status --short</code></pre>Ожидается пустой вывод. Затем переходите к публикации ветки.',
    ],
    why: 'На основном пути в\u00a0выбранные правки входит и\u00a0удаление specification.md; <code>.kilo/skills</code> уже входят в\u00a0рабочую копию.',
    gitNote: 'Для заполнения таблицы в редакторе команда Git не нужна.',
    result:
      'Документы шага 3 курса сохранены проверенной версией; код не менялся, задачи реализации открыты.',
    links: [],
    trouble:
      'Перед сохранением версии откройте список выбранных правок в\u00a0Source Control и\u00a0прочитайте разницу каждого файла. Если там приложение, ключи или лишние файлы, снимите только их из выбранных к\u00a0сохранению правок: секреты дают доступ к\u00a0чужим данным и\u00a0после отправки сохранённой версии остаются в\u00a0истории. Не сохраняйте непонятное состояние и\u00a0не закрывайте задачи реализации.',
    advanced:
      '<p>Тот же порядок в корне рабочей копии на ветке <code>course/your_login/stage-3-reset-years</code>; выбирайте UI или терминал, не повторяйте Commit. Инициализация с <code>--tools none</code> не создаёт каталог инструкций агента.</p><ol><li>В VS Code: до сохранения версии и ревью заполните <code>docs/course/requirements-traceability.md</code>: личная ветка, источники и связи требований, фактические главные спецификации и все активные изменения. Для основного маршрута запишите 7 требований, 23 сценария, 12 незавершённых задач и перенос 8/8. Факт принятия и идентификатор принятой версии появятся после ревью только в Jira/MR, не в этой таблице.</li><li>В VS Code: в Source Control выберите документы через <strong>Stage Changes</strong>: раздел шага 3 в AGENTS.md, README.md, таблицу связей и прочие docs/course, настройки и каталог openspec. Не выбирайте код, кеш, секреты, настройки входа или провайдера. В терминале:<pre><code>git add AGENTS.md README.md docs/course openspec</code></pre>Документы появятся в Staged Changes.</li><li>В VS Code: если существует обновлённый ai/request.md, выберите и его. В терминале:<pre><code>if [ -f ai/request.md ]; then git add -- ai/request.md; fi</code></pre>Выбран существующий файл запроса; при его отсутствии ничего не меняется.</li><li>В VS Code: если на личном компьютере инициализировали OpenCode, выберите фактически созданный .opencode/. В терминале:<pre><code>if [ -d .opencode ]; then git add -- .opencode; fi</code></pre>При отсутствии каталога ничего не меняется; .kilo/skills уже входят в рабочую копию.</li><li>В VS Code: на основном пути убедитесь, что удаление specification.md уже находится в Staged Changes после предыдущего шага; в варианте Б пункт пропустите. В терминале:<pre><code>git diff --cached --name-status -- specification.md</code></pre>Ожидается строка с D и specification.md. Если её нет, вернитесь к проверке переноса и удалению файла на предыдущем шаге.</li><li>В VS Code: просмотрите ошибки пробелов выбранных правок. Точнее В терминале:<pre><code>git diff --cached --check</code></pre>Ожидается пустой вывод; при сообщениях исправьте причину и повторите выбор файлов.</li><li>В VS Code: прочитайте каждый файл в <strong>Staged Changes</strong>. В терминале:<pre><code>git diff --cached</code></pre>Видны только документы планирования, включая состав и связи до ревью. Код не меняется. Все 12 задач реализации остаются незавершёнными на основном маршруте.</li><li>Во встроенном терминале проверьте форму изменения:<pre><code>openspec validate add-reset-and-years-term --strict</code></pre>Ожидается <code>Change &#39;add-reset-and-years-term&#39; is valid</code>; при ошибке сначала исправьте её.</li><li>В VS Code: нажмите <strong>Commit</strong> с пояснением <code>docs: описать сброс и срок в годах</code>. В терминале:<pre><code>git commit -m &quot;docs: описать сброс и срок в годах&quot;</code></pre>Сохранена одна проверенная версия документов.</li><li>В VS Code: проверьте состав коммита в истории. В терминале:<pre><code>git show --stat --oneline HEAD</code></pre>В версии только ожидаемые документы и удаление specification.md на основном пути.</li><li>В VS Code: проверьте пустой Source Control. В терминале:<pre><code>git status --short</code></pre>Ожидается пустой вывод. Затем переходите к публикации ветки.</li></ol><ol><li>В VS Code: при запросе организатора откройте последний коммит в истории. Точнее В терминале:<pre><code>git rev-parse HEAD</code></pre>Увидите идентификатор сохранённой версии. Факт принятия после ревью запишите в Jira/MR, а не в документы этой версии.</li></ol>',
    example: {
      label: 'Встроенный терминал VS Code · проверка перед сохранением версии',
      content: 'openspec validate add-reset-and-years-term --strict',
    },
    screenshots: [
      {
        src: 'assets/route-r3-vscode-staged-diff.png',
        previews: [
          {
            src: 'assets/route-r3-vscode-staged-diff-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r3-vscode-staged-diff-1200.webp',
            width: 1200,
          },
        ],
        width: 1229,
        height: 768,
        alt: 'VS Code Source Control: 14 подготовленных изменений шага 3 курса, включая удаление specification.md и\u00a0новое изменение OpenSpec; справа открыта разница выбранных правок AGENTS.md, где заменены только правила этапа, а\u00a0общие ограничения сохранены.',
        caption:
          'Перед сохранением версии откройте разницу выбранных правок: в\u00a0учебном примере всего 14 изменений, включая удаление рабочей specification.md. Справа заменены только правила этапа в\u00a0AGENTS.md; общие ограничения остались. Точный состав может отличаться, если вы обновляли другие учебные документы.',
      },
    ],
    figure: {
      html: '<figure class="course-figure course-figure--wide course-figure--process"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 202" role="img" aria-labelledby="r3-save-t r3-save-d"><title id="r3-save-t">Выбранные правки становятся сохранённой версией</title><desc id="r3-save-d">Ученик выбирает только документы планирования, читает их разницу и\u00a0сохраняет версию с\u00a0пояснением.</desc><defs><marker id="r3-save-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker></defs><g><rect x="24" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="56">Выберите документы</text><text class="course-figure__small" x="44" y="86">AGENTS.md, README.md</text><text class="course-figure__small" x="44" y="110">docs/course и\u00a0openspec/</text><text class="course-figure__small" x="44" y="134">Удаление specification.md</text><text class="course-figure__small" x="44" y="158">ai/request.md — если существовал.</text></g><path d="M360 115H432" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-save-arrow)"/><g><rect x="432" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="452" y="56">Проверьте разницу</text><text class="course-figure__small" x="452" y="86">Source Control → выбранный файл</text><text class="course-figure__small" x="452" y="110">Прочитайте каждую правку.</text><text class="course-figure__small" x="452" y="134">Проверьте форму; задачи открыты</text><text class="course-figure__small" x="452" y="158">Код и\u00a0личные настройки не выбраны.</text></g><path d="M768 115H840" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-save-arrow)"/><g><rect x="840" y="24" width="336" height="158" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="860" y="56">Сохраните версию</text><text class="course-figure__small" x="860" y="86">Кнопка Commit в\u00a0VS Code</text><text class="course-figure__small" x="860" y="110">docs: описать сброс и\u00a0срок в\u00a0годах</text><text class="course-figure__small" x="860" y="134">Проверьте состав сохранения.</text><text class="course-figure__small" x="860" y="158">Список изменений должен быть пуст.</text></g></svg></div><figcaption>Как сохранять версии — <a href="p2-git.html#step-04">подготовка «Markdown, Git, GitLab»: раздел «Измените документ и сравните историю»</a>; здесь сохраняется спецификация шага 3 курса.</figcaption></figure>',
    },
    nextUse: { href: '#step-08' },
  },
];
