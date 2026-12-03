import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Разберите развилку, только если она осталась',
    figure: {
      html: '<figure class="course-figure course-figure--wide"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 224" role="img" aria-labelledby="r4explore-t r4explore-d" ><title id="r4explore-t">Развилка: сравнить и\u00a0выбрать</title><desc id="r4explore-d">Открытые вопросы сравнивают по вариантам без правок файлов; выбранное решение подтверждает человек, а\u00a0при отсутствии вопросов шаг пропускается.</desc><defs><marker id="r4explore-arrow-paper" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#c6c9be"/></marker><marker id="r4explore-arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker><marker id="r4explore-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#a86716"/></marker><marker id="r4explore-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#3f6f88"/></marker></defs><g><rect x="24" y="32" width="260" height="170" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="64" >Открытые вопросы</text><text class="course-figure__small" x="44" y="90" >после обсуждения</text><text class="course-figure__small" x="44" y="112" >решаете вы</text><text class="course-figure__small" x="44" y="134" >пример: границы,</text><text class="course-figure__small" x="44" y="156" >дроби, сброс,</text><text class="course-figure__small" x="44" y="178" >очистка результатов</text></g><path d="M284 71H360" fill="none" stroke="#3f6f88" stroke-width="2.5" marker-end="url(#r4explore-arrow-blue)"/><text class="course-figure__small" x="322" y="53" text-anchor="middle">сравнить</text><path d="M284 165H360" fill="none" stroke="#3f6f88" stroke-width="2.5" marker-end="url(#r4explore-arrow-blue)"/><g><rect x="360" y="32" width="300" height="78" rx="12" fill="#fff6e3" stroke="#a86716" stroke-width="1.5"/><text class="course-figure__title" x="380" y="64" >Вариант А</text><text class="course-figure__small" x="380" y="90" >плюсы и\u00a0цена</text></g><g><rect x="360" y="126" width="300" height="78" rx="12" fill="#fff6e3" stroke="#a86716" stroke-width="1.5"/><text class="course-figure__title" x="380" y="158" >Вариант Б</text><text class="course-figure__small" x="380" y="184" >плюсы и\u00a0цена</text></g><path d="M660 71C700 71,700 118,760 118" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4explore-arrow-green)"/><path d="M660 165C700 165,700 118,760 118" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r4explore-arrow-green)"/><text class="course-figure__small" x="710" y="55" text-anchor="middle">выбрать</text><g><rect x="760" y="32" width="416" height="170" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="780" y="64" >Выбранное решение</text><text class="course-figure__small" x="780" y="90" >Итог подтверждаете вы.</text><text class="course-figure__small" x="780" y="112" >Если вопросов не осталось,</text><text class="course-figure__small" x="780" y="134" >запишите это в\u00a0файл</text><text class="course-figure__small" x="780" y="156" >и\u00a0пропустите шаг сравнения:</text><text class="course-figure__small" x="780" y="178" >решение — за вами.</text></g></svg></div><figcaption>Учебная схема: вопросы → сравнение вариантов → подтверждённое решение.</figcaption></figure>',
    },
    actions: [
      'Прочитайте открытые вопросы обсуждения. Если все существенные решения приняты, подтвердите как человек отсутствие развилки, запишите пропуск шага и\u00a0переходите к\u00a0созданию изменения.',
      'Только если остался важный выбор между вариантами (настоящая развилка), отправьте сообщение ниже: модель сравнивает варианты по текущим документам, но не меняет файлы.',
      'После выбора подтвердите итог. Разбирайте развилку, только если после обсуждения остались вопросы; не повторяйте в\u00a0ней уже принятое решение.',
    ],
    links: [
      ['OpenSpec: официальная документация', '../corporate-resources.html#external-resources'],
    ],
    result:
      'Вы подтвердили выбранное решение либо отсутствие развилки и\u00a0пропуск шага; можно создавать изменение.',
    trouble:
      'Если разбор лишь пересказывает уже принятое решение или начинает писать изменение, остановите его и\u00a0вернитесь к\u00a0подтверждённому итогу обсуждения.',
    advanced:
      '<details class="beginner-extra"><summary>Продвинутый вариант · OpenCode · только личный компьютер</summary><div class="beginner-extra__body"><p>При настоящей развилке отправьте то же сообщение без изменений в продолженной сессии OpenCode из <a href="#step-03">шага 3 «Подготовьте окружение навыком проекта»</a> — в той же папке требований на ветке <code>course/&lt;LOGIN&gt;/stage-4-amount-limits</code>. Результат тот же: сравнение вариантов по документам хранилища и фактическим действующим изменениям без правок файлов и без создания изменения; итог подтверждаете вы.</p></div></details>',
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
        alt: 'Панель Kilo в\u00a0VS Code: модель сообщает, что нерешённых вопросов не осталось и\u00a0разбор вариантов не нужен.',
        caption:
          'Тот же реальный кадр ответов на вопросы: в\u00a0этом примере нерешённых вопросов не осталось, поэтому шаг пропускается без разбора с\u00a0моделью. Кадр показывает только пропуск и\u00a0не демонстрирует разбор — при настоящей развилке используйте сообщение «Только при оставшейся развилке».',
      },
    ],
    example: {
      label: 'Только при оставшейся развилке',
      i18nPre: 'prompt',
      content:
        'Используй разбор вариантов OpenSpec (команда Explore) только для перечисленных нерешённых вопросов обсуждения вопросами (grill). Сравни варианты и последствия по документам текущего хранилища (Store) и всем действующим изменениям (active Changes); задай вопросы для выбора. Не меняй файлы и не создавай изменение (Change). После выбора обнови итог и дождись моего подтверждения.',
    },
    nextUse: { href: '#step-08' },
    why: 'Обсуждение нужно только для нерешённого выбора между допустимыми вариантами. Если выбор уже подтверждён, шаг можно пропустить; описание банковской интеграции в\u00a0design.md остаётся частью <a href="#step-08">шага 8 «Создайте изменение лимита суммы»</a>.',
  },
];
