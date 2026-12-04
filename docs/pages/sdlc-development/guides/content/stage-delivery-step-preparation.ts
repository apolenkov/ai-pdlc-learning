import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Подготовка',
    why: 'Навык уже подготовил папку кода на закреплённой версии сервиса. Сначала проверьте две рабочие копии и\u00a0указатель; новый форк нужен для отправки результатов.',
    actions: [
      'Разработчик — В GitLab: создайте форк репозитория кода, выданного организатором (<a href="https://github.com/apolenkov/ai-pdlc-learning-stage-4-code/tree/69a6f7ac94cfc84ed04eac8072e5bf4cff2fc8e2">учебный образец на GitHub</a>), и скопируйте его адрес в <code>&lt;FORK_CODE_URL&gt;</code>; <code>origin</code> не переназначайте. Подготовленный checkout описан в <a href="https://github.com/apolenkov/ai-pdlc-learning-stage-4-code/blob/69a6f7ac94cfc84ed04eac8072e5bf4cff2fc8e2/docs/developer-handoff.md#2-используйте-подготовленный-checkout-и-создайте-личную-ветку">инструкции разработчика, в шаге «Используйте подготовленный checkout и создайте личную ветку»</a>.<br>В терминале: нет команды Git для создания форка.',
      'Разработчик — используйте соседнюю подготовленную рабочую копию кода. Указатель уже настроен: в <code>openspec/</code> лежит только <code>config.yaml</code>, местных <code>specs/</code> и <code>changes/</code> нет. Переносить или удалять старые требования для нового комплекта не нужно. Чужие правки не заменяйте.',
      'Разработчик — сверьте версию рабочей копии требований: HEAD должен совпадать с принятым <code>PLANNING_SHA</code>.<br>В VS Code: откройте принятую папку требований. В терминале:<pre><code>git rev-parse HEAD</code></pre>Вывод — 40-символьный SHA; при расхождении остановитесь.',
      'Разработчик — проверьте, что в папке требований нет незакоммиченных правок.<br>В VS Code: убедитесь, что в Source Control нет изменений. В терминале:<pre><code>git status --short</code></pre>Пустой вывод — можно продолжать.',
      'Разработчик — сверьте версию подготовленной папки кода: HEAD должен совпадать с <code>SERVICE_SHA</code>.<br>В VS Code: откройте папку кода. В терминале:<pre><code>git rev-parse HEAD</code></pre>Вывод — 40-символьный SHA; при расхождении остановитесь.',
      'Разработчик — проверьте, что в папке кода нет незакоммиченных правок.<br>В VS Code: убедитесь, что в Source Control нет изменений. В терминале:<pre><code>git status --short</code></pre>Пустой вывод — можно продолжать.',
      'Разработчик — добавьте свой форк вторым адресом, <code>origin</code> оставьте адресом upstream.<br>В VS Code: откройте папку кода. В терминале:<pre><code>git remote add fork &quot;&lt;FORK_CODE_URL&gt;&quot;</code></pre>',
      'Разработчик — создайте личную ветку от проверенной версии кода.<br>В VS Code: в строке состояния выберите <strong>Create new branch</strong>. В терминале:<pre><code>git switch -c course/&lt;LOGIN&gt;/stage-4-limit-credit-amount</code></pre>',
      'Разработчик — используйте CLI проекта, как на шаге 5: зависимости подготовленного комплекта уже установлены, <code>npm exec</code> запускает его OpenSpec. Если npm предлагает скачать пакет, остановитесь и проверьте установку с организатором. В терминале из корня папки кода проверьте указатель и список изменений:<pre><code>npm exec openspec -- list --json</code></pre>В JSON ожидаются <code>root.source: declared</code>, путь к вашей папке требований и её фактические Changes. Если выбран другой root — остановитесь. Эта проверка не запускает Apply и не доказывает реализацию.',
      'Разработчик — в терминале из той же папки проверьте принятое изменение практикума:<pre><code>npm exec openspec -- status --change limit-credit-amount --json</code></pre>Увидите статус <code>limit-credit-amount</code>. Если изменение отсутствует, остановитесь и сверьте выданный комплект с организатором; не создавайте отсутствующий Change ради проверки.',
      'Вместе — подтвердите пять условий перед кодом:<ul><li>HEAD требований равен принятому <code>PLANNING_SHA</code>; review требований и\u00a0tasks относится к\u00a0нему.</li><li>Личная ветка кода создана от точного <code>SERVICE_SHA</code>; review baseline и\u00a0runtime-тестов относится к\u00a0нему.</li><li>Владелец явно разрешил Apply конкретного <code>CHANGE</code> и\u00a0назвал охват.</li><li>Сессии явно разрешены оба root, прочитаны оба <code>AGENTS.md</code>.</li><li>Обе рабочие копии чисты, <code>.workspace</code> только для чтения.</li></ul>До выполнения всех условий разрешены только чтение и\u00a0проверки.',
    ],
    result:
      'Личная ветка <code>course/&lt;LOGIN&gt;/stage-4-limit-credit-amount</code> создана от SERVICE_SHA; origin сохранён, fork добавлен, Store подтверждён.',
    trouble:
      'При расхождении SHA, root или origin разработчик останавливается. Не регистрируйте другой Store и\u00a0не сбрасывайте существующую работу.',
    links: [],
    advanced: null,
    examples: [
      {
        label: 'Готовый указатель · openspec/config.yaml в\u00a0папке кода',
        content: 'store: sdd-credit-calculator-product-meta',
      },
    ],
    nextUse: { href: '#step-03' },
  },
];
