import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Откройте запрос на слияние (MR) и соберите одобрение',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — учебный образец</h4><ol><li>В VS Code: нажмите Publish Branch или Push в свой форк. В терминале:<pre><code>git push -u origin course/your_login/stage-3-reset-years</code></pre>Личная ветка опубликована.</li><li>В GitLab: создайте MR внутри форка из <code>course/your_login/stage-3-reset-years</code> в <code>course/your_login/stage-3-base</code>, не main. Укажите режим входа и ветку с правками. Состояние main учебного образца — 3 требования и 6 сценариев; состав будущего изменения и незавершённые задачи пересчитайте по файлам. Не приписывайте этому пути перенос 8/8 или состав основного маршрута. Далее используйте пары ревью, повторного Push и Merge основного порядка; правило приёмки то же.</li></ol>',
    actions: [
      'В VS Code: нажмите <strong>Publish Branch</strong> или <strong>Push</strong> в свой форк; принудительную отправку не используйте. В терминале:<pre><code>git push -u origin course/your_login/stage-3-reset-years</code></pre>Ветка опубликована в origin вашего форка.',
      'В GitLab: создайте <strong>Merge requests → New merge request</strong>: source <code>course/your_login/stage-3-reset-years</code>, target <code>course/your_login/stage-2-reset</code>, не main. Обе ветки и запрос должны быть в одном корпоративном форке. Проверьте Changes и Commits; дайте ссылку организатору.',
      'В GitLab: добавьте людей в поле <strong>Reviewers</strong>. Владелец продукта ставит одобрение кнопкой <strong>Approve</strong>, аналитик и техлид — комментарии к последней версии по <a href="index.html#acceptance-rule">правилу приёмки</a>. Автор не одобряет свой запрос. Если архитектор участвует, проверьте design.md.',
      'В VS Code: после исправлений обновите состав и связи в таблице до нового Commit. Повторите проверки и сохранение по командам из <a href="#step-07">предыдущего шага</a>.',
      'В VS Code: отправьте новый коммит кнопкой <strong>Push</strong>. В терминале:<pre><code>git push</code></pre>Тот же MR показывает новый коммит.',
      'В GitLab: После каждой правки в Reviewers нажмите <strong>Re-request review</strong>, ответьте в нитях и нажмите <strong>Resolve thread</strong> после согласования. Получите одобрение владельца продукта заново на последней версии.',
      'В GitLab: После одобрения последней версии по правилу приёмки примите правки в личную целевую ветку; перед этим после разбора комментариев снимите <strong>Delete source branch</strong> и нажмите <strong>Merge</strong> в личную целевую ветку. В учебном форке слияние выполняете вы; в команде — техлид (Maintainer), <a href="s4-team.html#step-04">как это устроено в команде</a>. Общую main не меняйте. Приняты требования и план, реализация не выполнена; изменение остаётся активным.',
    ],
    gitNote: 'Для одобрения в GitLab команда Git не нужна.',
    result:
      'Запрос показывает только изменения шага 3 курса поверх личной целевой ветки и\u00a0принят после одобрения последней версии по правилу приёмки.',
    links: [],
    trouble:
      'Если целевая ветка — <code>main</code>, разница содержит чужую историю или ветки находятся в\u00a0разных репозиториях, исправьте направление запроса и\u00a0проверьте адрес своего форка до проверки. Если проверяющих нет, оставьте запрос открытым: приёмка ожидается, шаг\u00a03 курса не завершён; модель и\u00a0проверка формы не заменяют одобрение людей.',
    advanced:
      '<p>Тот же порядок публикации, ревью и слияния; UI-only действия имеют явную строку без команды.</p><ol><li>В VS Code: нажмите <strong>Publish Branch</strong> или <strong>Push</strong> в свой форк; принудительную отправку не используйте. В терминале:<pre><code>git push -u origin course/your_login/stage-3-reset-years</code></pre>Ветка опубликована в origin вашего форка.</li><li>В GitLab: создайте <strong>Merge requests → New merge request</strong>: source <code>course/your_login/stage-3-reset-years</code>, target <code>course/your_login/stage-2-reset</code>, не main. Обе ветки и запрос должны быть в одном корпоративном форке. Проверьте Changes и Commits; дайте ссылку организатору.</li><li>В GitLab: добавьте людей в поле <strong>Reviewers</strong>. Владелец продукта ставит одобрение кнопкой <strong>Approve</strong>, аналитик и техлид — комментарии к последней версии по <a href="index.html#acceptance-rule">правилу приёмки</a>. Автор не одобряет свой запрос. Если архитектор участвует, проверьте design.md.</li><li>В VS Code: после исправлений обновите состав и связи в таблице до нового Commit. Повторите проверки и сохранение по командам из <a href="#step-07">предыдущего шага</a>.</li><li>В VS Code: отправьте новый коммит кнопкой <strong>Push</strong>. В терминале:<pre><code>git push</code></pre>Тот же MR показывает новый коммит.</li><li>В GitLab: После каждой правки в Reviewers нажмите <strong>Re-request review</strong>, ответьте в нитях и нажмите <strong>Resolve thread</strong> после согласования. Получите одобрение владельца продукта заново на последней версии.</li><li>В GitLab: После одобрения последней версии по правилу приёмки примите правки в личную целевую ветку; перед этим после разбора комментариев снимите <strong>Delete source branch</strong> и нажмите <strong>Merge</strong> в личную целевую ветку. В учебном форке слияние выполняете вы; в команде — техлид (Maintainer), <a href="s4-team.html#step-04">как это устроено в команде</a>. Общую main не меняйте. Приняты требования и план, реализация не выполнена; изменение остаётся активным.</li></ol><ol><li>В GitLab: проверьте исходную ветку в Repository → Branches. Точнее В терминале:<pre><code>git ls-remote --heads origin course/your_login/stage-3-reset-years</code></pre>Увидите идентификатор опубликованной ветки.</li></ol>',
    example: {
      label: 'Поля запроса на слияние основного маршрута',
      i18nPre: 'template',
      content:
        'source: course/your_login/stage-3-reset-years\nbase: course/your_login/stage-2-reset\nmerge в общую main: нет',
    },
    screenshots: [
      {
        src: 'assets/gitlab-mr-branches-r3.png',
        previews: [
          {
            src: 'assets/gitlab-mr-branches-r3-600.webp',
            width: 600,
          },
          {
            src: 'assets/gitlab-mr-branches-r3-1200.webp',
            width: 1200,
          },
        ],
        width: 2880,
        height: 1510,
        alt: 'Открытый запрос на слияние шага 3 курса в\u00a0личном форке GitLab: исходная ветка course/demo/stage-3-reset-years, целевая — course/demo/stage-2-reset.',
        caption:
          'Запрос на слияние шага 3 курса внутри форка. Исходная — личная ветка шага 3 курса, целевая — личная ветка шага 2 курса. В\u00a0кадре — демонстрационные ветки course/demo/… вместо ваших course/your_login/…',
      },
    ],
    why: 'Работа с\u00a0запросом — <a href="p2-git.html#step-10">подготовка «Markdown, Git, GitLab»: раздел «Откройте Merge Request для intent.md»</a>.',
    figure: {
      html: '<figure class="course-figure course-figure--wide course-figure--process"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 178" role="img" aria-labelledby="r3-review-t r3-review-d"><title id="r3-review-t">Одобрение и комментарии; архитектор — по признакам</title><desc id="r3-review-d">Проверяющие дают одобрение последней версии по правилу приёмки; архитектор подключается по признакам или при споре.</desc><g><rect x="24" y="24" width="264" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="56">Владелец продукта ✓</text><text class="course-figure__small" x="44" y="86">«Это то, что я\u00a0просил».</text><text class="course-figure__small" x="44" y="110">Сверяет с\u00a0замыслом.</text><text class="course-figure__small" x="44" y="134">Одобрение даёт владелец продукта.</text></g><g><rect x="320" y="24" width="264" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="340" y="56">Аналитик ✓</text><text class="course-figure__small" x="340" y="86">Проверяет смысл и\u00a0полноту.</text><text class="course-figure__small" x="340" y="110">Сверяет все сценарии.</text><text class="course-figure__small" x="340" y="134">Комментарий обязателен.</text></g><g><rect x="616" y="24" width="264" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="636" y="56">Техлид ✓</text><text class="course-figure__small" x="636" y="86">Проверяет реализуемость.</text><text class="course-figure__small" x="636" y="110">Сверяет требования и\u00a0план.</text><text class="course-figure__small" x="636" y="134">Комментарий обязателен.</text></g><g><rect x="912" y="24" width="264" height="134" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5" stroke-dasharray="7 5"/><text class="course-figure__title" x="932" y="56">Архитектор ✓</text><text class="course-figure__small" x="932" y="86">По признакам или при споре.</text><text class="course-figure__small" x="932" y="110">Решает спор; пишет design.md</text><text class="course-figure__small" x="932" y="134">Комментирует при подключении.</text></g></svg></div><p>В\u00a0своём форке направьте запрос из stage-3-reset-years в\u00a0личную целевую ветку (основной маршрут — stage-2-reset; вход с\u00a0учебного образца — stage-3-base). После одобрения последней версии по правилу приёмки примите правки. Папка изменения остаётся активной: реализация не выполнена.</p><figcaption>Учебный пример: поля запроса шага 3 курса в\u00a0форке.</figcaption></figure>',
    },
    nextUse: { href: '#step-09' },
  },
];
