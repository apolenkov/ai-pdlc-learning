import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    anchor: 'step-09',
    title: 'Запишите и отправьте новую правку',
    why: 'Push отправляет сохранённые Commit в репозиторий GitLab. Это другое действие, чем Commit: после Commit версия есть только на вашем компьютере, пока вы не сделали Push. Для новой ветки VS Code предлагает Publish Branch. Merge — отдельное действие: он понадобится позже, чтобы принять правку в целевую ветку.',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 172" role="img" aria-labelledby="f5-t f5-d"><title id="f5-t">Ваша ветка отправляется в GitLab</title><desc id="f5-d">Сохранённые версии вашей ветки отправляются с\u00a0компьютера в\u00a0выбранный репозиторий GitLab.</desc><defs><marker id="f5-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"></path></marker><marker id="f5-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"></path></marker><marker id="f5-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"></path></marker><marker id="f5-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"></path></marker></defs><g><rect x="24" y="20" width="492" height="132" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"></rect><text class="course-figure__title" x="44" y="52">Ваша ветка</text><text class="course-figure__small" x="44" y="80">На компьютере</text><text class="course-figure__small" x="44" y="104">Сохранённая версия</text><text class="course-figure__small" x="44" y="128">Файлы и\u00a0история личной ветки</text></g><g><rect x="684" y="20" width="492" height="132" rx="12" fill="#fff6e3" stroke="#c6c9be" stroke-width="1.5"></rect><text class="course-figure__title" x="704" y="52">Ваша ветка</text><text class="course-figure__small" x="704" y="80">В\u00a0репозитории GitLab</text><text class="course-figure__small" x="704" y="104">Та же сохранённая версия</text><text class="course-figure__small" x="704" y="128">Можно открыть запрос на слияние</text></g><path d="M516 86H684" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#f5-arrow-green)"></path><text class="course-figure__small course-figure__arrow-label" x="600" y="68" text-anchor="middle">Push: отправить</text></svg></div><figcaption>Учебная схема: Push отправляет версии вашей отдельной ветки в GitLab; Merge с основной веткой — отдельное действие.</figcaption></figure>',
    },
    actions: [
      'В VS Code: проверьте пустой Source Control.<br>В терминале:<pre><code>git status</code></pre>Ожидается working tree clean; иначе сохраните свои правки до продолжения.',
      'В VS Code: выберите main в строке состояния.<br>В терминале:<pre><code>git switch main</code></pre>Текущая ветка — main; уже слитая другая-граница для нового запроса не подходит.',
      'В VS Code: откройте встроенный терминал; для гарантии fast-forward-only используйте команду, не обычную кнопку Pull. Если origin — другой форк, выполните только <a href="#pull-accepted-main">получение main из согласованного проекта</a> вместо этого Pull, затем вернитесь к созданию limit-rows; весь будущий шаг приёмки пока не выполняйте.<br>В терминале:<pre><code>git pull --ff-only</code></pre>main актуальна; при отказе fast-forward сохраните состояние и обратитесь к организатору.',
      'В VS Code: выберите Create new branch → limit-rows.<br>В терминале:<pre><code>git switch -c limit-rows</code></pre>Создана новая ветка от актуальной main.',
      'В VS Code: добавьте в «Границы» intent.md пункт «- Выгружается не больше 10 000 строк» и сохраните файл. В редакторе виден новый пункт.',
      'В VS Code: откройте разницу intent.md в Source Control.<br>В терминале:<pre><code>git diff -- intent.md</code></pre>Видно только добавление предела выгрузки.',
      'В VS Code: выберите intent.md через Stage Changes.<br>В терминале:<pre><code>git add intent.md</code></pre>Правка выбрана для версии.',
      'В VS Code: нажмите Commit с причиной «Добавить предел выгрузки».<br>В терминале:<pre><code>git commit -m &quot;Добавить предел выгрузки&quot;</code></pre>Создана версия с новым пределом.',
      'В VS Code: нажмите <strong>Publish Branch</strong> («Опубликовать ветку»). В GitLab проверьте ветку limit-rows с новой строкой; в целевой main её пока нет.<br>В терминале:<pre><code>git push -u origin limit-rows</code></pre>При следующих отправках этой ветки достаточно git push.',
    ],
    gitNote: 'Для правки текста в редакторе команда Git не нужна.',
    result:
      'В GitLab появилась новая ветка с новой строкой; целевая main ещё без этой строки. После Push версия останется в GitLab, даже если вы потеряете рабочую копию.',
    trouble:
      'Если GitLab не принимает Push, проверьте вход, сеть и право записи. При 401/403 или запрете записи остановитесь и попросите владельца проекта помочь; не отправляйте работу в личный или незнакомый проект.',
    advanced: null,
    links: [['Сохранение и отправка в GitLab', 'https://docs.gitlab.com/topics/git/commit/']],
    screenshots: [
      {
        src: 'assets/intent-vscode-publish-branch.png',
        previews: [
          {
            src: 'assets/intent-vscode-publish-branch-600.webp',
            width: 600,
          },
          {
            src: 'assets/intent-vscode-publish-branch-1200.webp',
            width: 1200,
          },
        ],
        width: 1440,
        height: 900,
        alt: 'Панель Source Control в VS Code: ветка limit-rows с записью «Добавить предел выгрузки» ещё не отправлена, доступна кнопка Publish Branch; в редакторе intent.md с новым пунктом «Выгружается не больше 10 000 строк». Имя автора на снимке заменено на «Ученик».',
        caption:
          'Ветка limit-rows записана, но ещё не отправлена: кнопка Publish Branch выполняет git push -u origin limit-rows. Кнопка на снимке ещё не нажата.',
      },
    ],
    nextUse: { href: '#step-10' },
  },
];
