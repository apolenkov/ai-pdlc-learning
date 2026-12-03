import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';
import { figure } from './stage-3-preparation-figure-rules.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Обновите правила и\u00a0подготовьте OpenSpec',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — учебный образец</h4><p>В\u00a0учебном образце шага 3 курса OpenSpec и\u00a0инструкции уже настроены: правка AGENTS.md и\u00a0команда init не нужны — прочитайте <code>AGENTS.md</code> и <code>openspec/config.yaml</code>, затем переходите к\u00a0созданию папки изменения. В <code>.agents/skills/</code> проверьте маршрутизатор <code>openspec</code> и три навыка планирования: <code>openspec-explore</code>, <code>openspec-propose</code>, <code>openspec-update-change</code>. Если пользуетесь OpenCode на личном компьютере, подключите его по корпоративной инструкции.</p>',
    actions: [
      'В\u00a0VS Code обновите <code>AGENTS.md</code>: замените только раздел правил текущего этапа блоком ниже; команды, соглашения и\u00a0остальные запреты сохраните. Модель читает <code>AGENTS.md</code> при каждом вызове, поэтому файл задаёт границы этапа: что сейчас можно и\u00a0нельзя, в\u00a0частности нельзя выполнять шаг за\u00a0ученика. Зачем нужен этот файл\u00a0— в\u00a0<a href="p4-metarepository.html#readme-agents">подготовке «Мета-репозиторий», раздел «README.md, AGENTS.md и\u00a0CONTEXT.md»</a>.',
      'Там же обновите раздел текущего этапа в <code>README.md</code>: замените <code>Текущий этап: шаг 2; требования в specification.md</code> на <code>Текущий этап: шаг 3; переносим восемь сценариев шага 2 в openspec/changes/add-reset-and-years-term; исходник specification.md остаётся до сверки</code>. README читают человек и проверка курса: по нему видно, где сейчас лежат требования. После сверки обновите итоговую ссылку на\u00a0шаге 6.',
      'Во встроенном терминале VS Code из корня проекта выполните <code>openspec init --tools none --language ru --no-animation .</code>: команда создаёт структуру OpenSpec; <code>--tools none</code> означает «без создания инструкций для модели».',
      'В проводнике VS Code проверьте настройки <code>openspec/config.yaml</code> и файлы <code>openspec/specs/.gitkeep</code> и <code>openspec/changes/archive/.gitkeep</code>. Они сохраняют пустые папки в\u00a0Git. Инструкции для модели ищите в <code>.agents/skills/</code>. Логины, кеш и\u00a0личные настройки в\u00a0Git не добавляйте. Затем переходите к\u00a0работе с\u00a0изменением.',
    ],
    why: 'Навыки для модели поставляет организатор. Команда <code>openspec init --tools none</code> не создаёт и\u00a0не меняет навыки.',
    result:
      'Правила AGENTS.md согласованы с\u00a0шагом 3 курса; структура OpenSpec подготовлена в\u00a0существующем репозитории документов.',
    links: [],
    trouble:
      'Если <code>node</code> или <code>openspec</code> не найдены, инициализация завершилась ошибкой или открыта другая корневая папка, остановитесь и\u00a0передайте точную ошибку организатору. Если в <code>.agents/skills/</code> нет навыков OpenSpec, сообщите организатору, какие файлы видны в\u00a0проводнике. Не создавайте навыки сами.',
    advanced:
      '<p>В VS Code: откройте встроенный терминал в корне той же рабочей копии на ветке <code>course/your_login/stage-3-reset-years</code>. Это альтернатива основному порядку: правки AGENTS.md и README.md делайте в редакторе, уже выполненный init повторно не запускайте. Команды по шагам:</p><ol><li>Проверьте версию Node. В терминале:<pre><code>node --version</code></pre>Увидите номер версии Node.</li><li>Проверьте версию OpenSpec. В терминале:<pre><code>openspec --version</code></pre>Увидите номер версии OpenSpec.</li><li>В VS Code: проверьте список Source Control.<br>В терминале:<pre><code>git status --short</code></pre>После редактирования ожидаются AGENTS.md и README.md; пустой вывод допустим только до этих правок. Посторонние изменения сначала разберите с организатором.</li><li>Настройте OpenSpec в папке. В терминале:<pre><code>openspec init --tools none --language ru --no-animation .</code></pre>Увидите сообщение о настройке OpenSpec.</li><li>В VS Code: снова проверьте Source Control.<br>В терминале:<pre><code>git status --short</code></pre>Увидите новые файлы OpenSpec в списке изменений.</li></ol>',
    example: {
      label: 'Встроенный терминал VS Code · корень репозитория',
      content: 'openspec init --tools none --language ru --no-animation .',
    },
    examples: [
      {
        label:
          'Раздел правил шага 3 курса для AGENTS.md (заменяет правила предыдущего этапа; остальной файл сохраняется)',
        i18nPre: 'template',
        content:
          'Текущий этап: ручная работа ученика с OpenSpec (шаг 3). Разрешены документы планирования OpenSpec и трассировка требований.\nНа этом этапе приложение не разрабатывается и не проверяется: все унаследованные и новые требования остаются в активном изменении с незавершёнными задачами.\nЗапрещены код, реализация по задачам, архивирование и перенос разницы и закрытие задач реализации. Модель подключается только в отдельном необязательном упражнении после принятия документов шага 3.',
      },
    ],
    screenshots: [
      {
        src: 'assets/route-r3-vscode-init-current.jpg',
        previews: [
          {
            src: 'assets/route-r3-vscode-init-current-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r3-vscode-init-current-1152.webp',
            width: 1152,
          },
        ],
        width: 1152,
        height: 768,
        alt: 'Проводник VS Code после openspec init --tools none на ветке course/demo/stage-3-reset-years: раскрытый .agents/skills с\u00a0маршрутизатором openspec и\u00a0навыками openspec-explore, openspec-propose и\u00a0openspec-update-change и\u00a0новый корень openspec с\u00a0changes, specs и\u00a0config.yaml; в\u00a0редакторе открыт созданный config.yaml со schema: spec-driven и\u00a0Language: ru.',
        caption:
          'Реальный кадр после openspec init --tools none на демо-ветке course/demo/stage-3-reset-years: маркер 1 — .agents/skills с\u00a0маршрутизатором openspec и\u00a0тремя навыками планирования, они уже входили в\u00a0рабочую копию; маркер 2 — созданный командой корень openspec с\u00a0открытым config.yaml. Обновление AGENTS.md и\u00a0README.md кадром не подтверждается — проверьте в\u00a0своей рабочей копии.',
        markers: [
          {
            label: '1',
            left: 4.5,
            top: 12.4,
            width: 21,
            height: 20.4,
          },
          {
            label: '2',
            left: 4.5,
            top: 43.9,
            width: 15.5,
            height: 11.8,
          },
        ],
      },
    ],
    figure,
    nextUse: { href: '#step-04' },
  },
];
