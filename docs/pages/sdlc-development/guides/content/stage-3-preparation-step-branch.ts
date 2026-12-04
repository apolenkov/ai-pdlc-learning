import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

const branchActions = [
  'Для каждого действия выберите UI или терминал, второй способ не повторяйте. В VS Code: откройте ту же папку шагов 1–2, проверьте принятую ветку <code>course/your_login/stage-2-reset</code> и пустой Source Control.<br>В терминале:<pre><code>git status --short --branch</code></pre>Ожидается stage-2-reset без файловых изменений; при другом состоянии сверьтесь с организатором до создания ветки.',
  'В VS Code: нажмите имя ветки → <strong>Create new branch</strong> → <code>course/your_login/stage-3-reset-years</code>.<br>В терминале:<pre><code>git switch -c course/your_login/stage-3-reset-years</code></pre>Создана личная ветка от принятого результата шага 2 курса.',
  'В VS Code: после создания проверьте имя <code>course/your_login/stage-3-reset-years</code> и пустой Source Control.<br>В терминале:<pre><code>git status --short --branch</code></pre>Ожидается <code>## course/your_login/stage-3-reset-years</code> без файловых изменений. Ваш specification.md остался в той же папке; можно переходить к смене правил этапа.',
];

export const steps: LearnerStep[] = [
  {
    title: 'Создайте свою ветку от результата шага 2 курса',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — старт с учебного образца шага 3 курса</h4><p>Учебный образец — подготовленная точка входа с\u00a0приложением и\u00a0собственным проверяемым состоянием, а\u00a0не ваша история шагов 1–2 курса. Для каждого действия выберите UI или терминал, не выполняйте оба способа подряд.</p><ol><li>В GitLab: откройте образец и нажмите Fork → своё пространство → Create fork. Создан ваш форк.</li><li>В VS Code: выберите Git: Clone, адрес своего форка и папку назначения. В терминале:<pre><code>git clone https://gitlab.example.invalid/your_login/ai-pdlc-learning-stage-3.git</code></pre>Увидите новую папку ai-pdlc-learning-stage-3 с файлами и историей.</li><li>В VS Code: откройте созданную папку через File → Open Folder. В терминале родительской папки:<pre><code>cd ai-pdlc-learning-stage-3</code></pre>Увидите приглашение терминала с именем папки.</li><li>В VS Code: в Source Control Graph найдите коммит <code>17d105dc714948f317ef78804df1eec38f3acf8d</code>. Выберите Checkout (Detached), затем Git: Create Branch... и задайте имя <code>course/your_login/stage-3-base</code>.<br>В терминале:<pre><code>git switch -c course/your_login/stage-3-base 17d105dc714948f317ef78804df1eec38f3acf8d</code></pre>Увидите сообщение о переключении на новую ветку.</li><li>Установите зависимости проекта. В терминале:<pre><code>npm ci</code></pre>Увидите установку пакетов без ошибок.</li><li>Запустите проверку проекта. В терминале:<pre><code>npm run check</code></pre>Увидите успешный результат проверки.</li><li>В VS Code: нажмите Publish Branch и выберите свой форк origin. В терминале:<pre><code>git push -u origin course/your_login/stage-3-base</code></pre>Увидите строки отправки.</li><li>В VS Code: нажмите имя ветки → Create new branch → course/your_login/stage-3-reset-years. В терминале:<pre><code>git switch -c course/your_login/stage-3-reset-years</code></pre>Увидите сообщение о переключении на новую ветку.</li><li>В VS Code: проверьте имя ветки в строке состояния и пустой Source Control. В терминале:<pre><code>git status --short --branch</code></pre>Увидите имя stage-3-reset-years и пустой список изменений.</li></ol><p>После команд следуйте README учебного образца от раздела «Сверьте baseline» («Сверьте исходное состояние») и\u00a0продолжайте этот гайд со смены правил этапа. Дальше по маршруту: перенос восьми сценариев и\u00a0удаление specification.md к\u00a0образцу не применяются — состав требований и\u00a0числа фиксируйте только по его фактическим файлам.</p>',
    actions: branchActions,
    why: 'Своя ветка наследует принятую версию шага 2 курса. Работа с\u00a0веткой — <a href="p2-git.html#step-06">подготовка «Markdown, Git, GitLab»: раздел «Создайте ветку для другой границы»</a>.',
    gitNote: 'Для создания форка в GitLab команда Git не нужна.',
    result:
      'Личная ветка <code>course/your_login/stage-3-reset-years</code> создана от проверенного исходного состояния; список изменений пуст.',
    links: [],
    trouble:
      'Если в\u00a0строке состояния другая ветка или список изменений не пуст, остановитесь; при сомнении в\u00a0источнике сверьте точную сохранённую версию в\u00a0закрытом блоке «Продвинутый вариант». Работайте только в личной ветке <code>course/your_login/stage-3-reset-years</code>; не подставляйте main вместо неё; правки и историю сохраняйте; принудительную отправку не применяйте.',
    advanced: `<p>Те же действия из принятой ветки шага 2 курса. Выберите UI или терминал для каждого пункта, не создавайте ветку повторно.</p><ol>${branchActions.map((action) => `<li>${action}</li>`).join('')}</ol><p>HEAD — последняя сохранённая версия выбранной ветки. Только при сомнении в источнике, до создания ветки: в GitLab откройте последний рассмотренный коммит принятого MR шага 2 и скопируйте SHA.<br>В терминале:<pre><code>git rev-parse HEAD</code></pre>Идентификатор должен совпасть с рассмотренным коммитом; при расхождении сохраните состояние и обратитесь к организатору.</p>`,
    screenshots: [
      {
        src: 'assets/route-r3-vscode-create-branch.png',
        previews: [
          {
            src: 'assets/route-r3-vscode-create-branch-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r3-vscode-create-branch-1200.webp',
            width: 1200,
          },
        ],
        width: 2880,
        height: 620,
        alt: 'Палитра веток VS Code с\u00a0введённым именем course/demo/stage-3-reset-years и\u00a0выбранным пунктом Create new branch; новая ветка создаётся от базы course/demo/stage-2-reset.',
        caption:
          'Создание ветки шага 3 курса в\u00a0VS Code над принятым результатом шага 2 курса: имя course/demo/stage-3-reset-years введено в\u00a0палитру, базой служит ветка stage-2-reset, а\u00a0новая ветка наследует последнюю версию без поиска её идентификатора.',
      },
    ],
    figure: {
      html: '<figure class="course-figure course-figure--wide course-figure--process"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 178" role="img" aria-labelledby="r3-branch-t r3-branch-d"><title id="r3-branch-t">Новая ветка от принятой версии шага 2</title><desc id="r3-branch-d">Ученик проверяет принятую ветку шага 2 и\u00a0чистоту списка изменений, затем создаёт личную ветку шага 3 в\u00a0той же рабочей копии.</desc><defs><marker id="r3-branch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker></defs><g><rect x="24" y="24" width="336" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="56">Принятый шаг 2</text><text class="course-figure__small" x="44" y="86">course/your_login/</text><text class="course-figure__small" x="44" y="110">stage-2-reset</text><text class="course-figure__small" x="44" y="134">Source Control — список пуст.</text></g><path d="M360 115H432" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-branch-arrow)"/><g><rect x="432" y="24" width="336" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="452" y="56">Та же папка · VS Code</text><text class="course-figure__small" x="452" y="86">Create new branch</text><text class="course-figure__small" x="452" y="110">Наследуем последний вариант шага 2.</text><text class="course-figure__small" x="452" y="134">Вторую копию не скачиваем.</text></g><path d="M768 115H840" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-branch-arrow)"/><g><rect x="840" y="24" width="336" height="134" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="860" y="56">Своя ветка шага 3</text><text class="course-figure__small" x="860" y="86">course/your_login/</text><text class="course-figure__small" x="860" y="110">stage-3-reset-years</text><text class="course-figure__small" x="860" y="134">Дальше — правила этапа.</text></g></svg></div><figcaption>Новая ветка создаётся от проверенного источника в\u00a0той же рабочей копии — вторая копия не\u00a0скачивается.</figcaption></figure>',
    },
    nextUse: { href: '#step-03' },
  },
];
