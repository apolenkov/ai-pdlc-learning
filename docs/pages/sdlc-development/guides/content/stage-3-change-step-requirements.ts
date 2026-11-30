import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

export const steps: LearnerStep[] = [
  {
    title: 'Соберите накопительные требования и\u00a0план',
    entryMode: {
      a: 'А — со своим результатом шага\u00a02',
      b: 'Б — отдельный старт с учебного образца',
    },
    variantB:
      '<h4>Вариант Б — учебный образец</h4><p>В\u00a0учебном образце используйте подтверждённое состояние приложения и\u00a0состав его README: переноса specification.md там нет, а\u00a0будущие сброс формы и срок в годах остаются в\u00a0активном изменении. Если существующая главная спецификация содержит изменяемое требование, его новую редакцию укажите в\u00a0разделе изменённых требований <code>MODIFIED Requirements</code>; новые требования — в\u00a0<code>ADDED Requirements</code>. Для каждого будущего поведения запишите сценарий «Когда / Тогда» в\u00a0spec.md, незавершённую задачу в\u00a0<code>tasks.md</code> строкой <code>- [ ]</code> и\u00a0способ проверки рядом с\u00a0задачей. Числа 8 из 8 и 23 / 12 относятся к варианту А; в варианте Б считайте по своим файлам.</p>',
    actions: [
      `Папка <code>openspec/specs/</code> пока пуста — так и должно быть: главная спецификация продукта появится, когда изменение примут и\u00a0заархивируют. Перенесите восемь сценариев из шага 2 и\u00a0требование о\u00a0сроке в\u00a0годах в <code>openspec/changes/add-reset-and-years-term/specs/credit-calculator/spec.md</code> под <code>ADDED Requirements</code> — это раздел новых требований. Правьте файл в\u00a0VS Code. Файл в <code>openspec/specs/</code> заводить вручную не нужно: его соберёт <code>openspec archive</code> из принятого изменения.`,
      'В файле изменений допустимы четыре заголовка разделов: <code>## ADDED Requirements</code> для новых требований, <code>## MODIFIED Requirements</code> для изменённых, <code>## REMOVED Requirements</code> для удалённых и <code>## RENAMED Requirements</code> для переименованных. Требование под другим заголовком, например <code>## DEPRECATED Requirements</code>, проверка отклонит.',
      'В каждом сценарии укажите условие <code>GIVEN</code> или действие <code>WHEN</code>, затем ожидаемый результат <code>THEN</code>. Для каждого будущего поведения запишите незавершённую задачу в <code>tasks.md</code> строкой <code>- [ ]</code> и\u00a0способ проверки рядом с\u00a0задачей.',
      `Результат шага 2 уже принят. Проверьте, что всё перенесли: в spec.md изменения 7 требований и 23 сценария (8 из шага 2 и новые), в tasks.md 12 незавершённых задач. Какой сценарий шага 2 куда попал — смотрите в <a href="#step-06">таблице связей</a> (файл <code>requirements-traceability.md</code>); то, что файл открывается без ошибок, ещё не значит, что перенесено всё.`,
    ],
    why: 'Накопительная спецификация сохраняет требования шага 2 курса и добавляет срок в годах. ADDED Requirements — «Добавленные требования», SHALL — «должен», GIVEN / WHEN / THEN — «Дано / Когда / Тогда». Ограничьте текст каждого требования 500 символами. Заголовок и\u00a0сценарии в\u00a0этот предел не входят. Вынесите примеры в\u00a0сценарии. В\u00a0tasks.md запись <code>- [ ]</code> означает незавершённую задачу.',
    result:
      'Требования со сценариями «Когда / Тогда» и\u00a0незавершённые задачи со способами проверки записаны в\u00a0spec.md и\u00a0tasks.md активного изменения; состав подтверждён пересчётом по фактическим файлам.',
    links: [],
    trouble:
      'Если <code>openspec validate --strict</code> сообщает <code>missing a WHEN/GIVEN step</code>, добавьте в\u00a0сценарий действие <code>WHEN</code> или условие <code>GIVEN</code>. При <code>missing a THEN step</code> укажите ожидаемый результат в\u00a0шаге <code>THEN</code>. Состояние документов и\u00a0успешная проверка формы не доказывают полноту. При другом счёте перечитайте все файлы разницы требований и\u00a0tasks.md; не добавляйте фиктивные сценарии или завершённые задачи ради числа.',
    advanced: null,
    example: {
      label: 'Фрагмент spec.md · срок в месяцах и годах',
      content: `## ADDED Requirements

### Requirement: Срок в месяцах и годах

Калькулятор SHALL принимать срок в месяцах или годах, если он равен положительному целому числу месяцев. В режиме лет кнопки меняют срок с шагом 0,5 года. Если при ручном вводе получается дробное число месяцев, калькулятор отклоняет его без округления.

#### Scenario: Четверть года
- **WHEN** пользователь вводит 0,25 года
- **THEN** калькулятор принимает срок, равный 3 месяцам

#### Scenario: Десятая доля года
- **WHEN** пользователь вводит 0,1 года
- **THEN** калькулятор отклоняет срок, равный 1,2 месяца`,
    },
    examples: [
      {
        label: 'Содержательный состав полного примера',
        content:
          '1. Ежемесячный платёж — 3 сценария: обычная ставка, нулевая ставка, округление при ставке 0%: 101 ₽ / 2 месяца → 51 ₽.\n2. Проверка суммы и ставки — 2 сценария.\n3. Срок в месяцах и годах — 6 сценариев: ошибки, перевод (0,5 года = 6 месяцев), эквивалентность (1,5 года = 18 месяцев), шаг кнопок 0,5 года, допустимые 0,25 года, недопустимые 0,1 года/1,5 месяца.\n4. Переключение сохраняет длительность без расчёта — 4 сценария: 240 месяцев ↔ 20 лет, после расчёта, 7 месяцев → приблизительный срок в годах с точным эквивалентом → ровно 7 месяцев, при ошибке меняется только единица (ввод, ошибка и «—» остаются).\n5. Ошибка очищает результат — 3 сценария: ошибка в месяцах, ошибка в годах, исправление.\n6. Сброс формы — 4 сценария: после успеха, после ошибки, повторный, в годах. Сброс сохраняет режим и возвращает 3 000 000 ₽, 16%, 240 месяцев либо 20 лет. Ошибки исчезают, результат «—», расчёт не запускается.\n7. Локальность и отсутствие хранения — 1 сценарий.\nИтого: 7 требований, 23 сценария; 12 задач реализации остаются незавершёнными. Код не меняется.',
      },
    ],
    screenshots: [
      {
        src: 'assets/route-r3-vscode-cumulative-contract.png',
        previews: [
          {
            src: 'assets/route-r3-vscode-cumulative-contract-600.webp',
            width: 600,
          },
          {
            src: 'assets/route-r3-vscode-cumulative-contract-1200.webp',
            width: 1200,
          },
        ],
        width: 2880,
        height: 1800,
        crop: { x: 696, y: 63, width: 942, height: 690 },
        alt: 'Фрагмент spec.md в VS Code с проверками суммы и ставки. На полном снимке рядом открыты дерево изменения add-reset-and-years-term и список задач tasks.md.',
        caption:
          'Фрагмент spec.md в изменении add-reset-and-years-term. Нажмите на снимок, чтобы увидеть дерево файлов и незавершённые задачи в tasks.md. Итоговые 7 требований, 23 сценария и\u00a012 задач подтверждаются пересчётом по файлам — в\u00a0кадре видна только часть списков.',
      },
    ],
    figure: {
      html: '<figure class="course-figure course-figure--wide course-figure--process"><div class="course-figure__viewport" role="group" tabindex="0" aria-label="Схема с\u00a0горизонтальной прокруткой при узком окне"><svg viewBox="0 0 1200 202" role="img" aria-labelledby="r3-contract-t r3-contract-d"><title id="r3-contract-t">От восьми сценариев к\u00a0накопительной спецификации</title><desc id="r3-contract-d">Восемь сценариев шага 2 сопоставляются с\u00a0накопительной спецификацией шага 3 и\u00a0её незавершёнными задачами.</desc><defs><marker id="r3-contract-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#216650"/></marker></defs><g><rect x="24" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="44" y="56">Исходник шага 2</text><text class="course-figure__small" x="44" y="86">specification.md</text><text class="course-figure__small" x="44" y="110">Восемь сценариев — сохранить все.</text><text class="course-figure__small" x="44" y="134">Главные спецификации пока пусты.</text><text class="course-figure__small" x="44" y="158">Шаг 2 уже принят людьми.</text></g><path d="M360 115H432" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-contract-arrow)"/><g><rect x="432" y="24" width="336" height="158" rx="12" fill="#fffdf8" stroke="#c6c9be" stroke-width="1.5"/><text class="course-figure__title" x="452" y="56">Требования шага 3</text><text class="course-figure__small" x="452" y="86">specs/credit-calculator/spec.md</text><text class="course-figure__small" x="452" y="110">ADDED — добавленные требования</text><text class="course-figure__small" x="452" y="134">7 требований · 23 сценария</text><text class="course-figure__small" x="452" y="158">Добавлен срок в\u00a0годах.</text></g><path d="M768 115H840" fill="none" stroke="#216650" stroke-width="2.5" marker-end="url(#r3-contract-arrow)"/><g><rect x="840" y="24" width="336" height="158" rx="12" fill="#e3f0ea" stroke="#216650" stroke-width="1.5"/><text class="course-figure__title" x="860" y="56">План реализации</text><text class="course-figure__small" x="860" y="86">tasks.md — 12 незавершённых задач</text><text class="course-figure__small" x="860" y="110">Каждая задача связана с\u00a0проверкой.</text><text class="course-figure__small" x="860" y="134">Перенос 8/8 — проверить по файлам.</text><text class="course-figure__small" x="860" y="158">Реализация ещё не выполнена.</text></g></svg></div><figcaption>Числа относятся к\u00a0основному маршруту; в\u00a0учебном образце состав сверяют по его файлам.</figcaption></figure>',
    },
    nextUse: { href: '#step-06' },
  },
];
