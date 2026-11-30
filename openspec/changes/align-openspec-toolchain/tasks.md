## 1. Версии

- [x] 1.1 `corporate-resources.html`: установка, ожидаемый вывод и описание lock-файлов — OpenSpec 2.2.0
- [x] 1.2 `stage-4-team-step-setup.ts`: обе команды CI — `@fission-ai/openspec@2.2.0`
- [x] 1.3 `package.json` курса: `spec:check` на 2.2.0
- [x] 1.4 Node.js: 22.20.0+ для OpenSpec через npm (проверить все места из 1.x-правки), 26+ для сборки сайта (`prerequisites.ts`)
- [x] 1.5 Тесты: `learner-guide-resources`, `learner-guide-team-store`, `learner-guide-delivery` ждут 2.2.0

## 2. Навыки и пути

- [x] 2.1 `stage-3-preparation.ts`, `stage-3-review.ts`, `corporate-resources.html`: `.kilo/skills` → `.agents/skills/` (три навыка планирования и маршрутизатор `openspec`); текст про `.opencode/skills` развести с установкой навыков OpenSpec
- [x] 2.2 `stage-4-new.ts`: `openspec init --tools kilocode --scope project --language ru --no-animation .`, проверка `.agents/skills/openspec/SKILL.md`, без `.kilo/command/` и `.kilocode/skills/`
- [x] 2.3 `guides/metarepository.md`: `--scope project`, состав MR (`.agents/skills/`, `.claude/skills/`), `update --dry-run` перед `update`
- [x] 2.4 `docs/REPO-GUIDE.md` и `.gitignore`: локальная установка автора с `--scope project`, игнор маршрутизатора `openspec` в `.agents/skills/` и `.claude/skills/`
- [x] 2.5 Справка о переходе: `/opsx:propose` → `openspec-propose` и `/openspec` (в Codex — `$openspec`)
- [x] 2.6 Кадр проводника шага 3: переснять с `.agents/skills/`, обновить изображение, превью, подпись, alt и маркеры
- [x] 2.7 Тесты гайдов: положительные ожидания — новые пути; запрещающие проверки старых команд оставить

## 3. Строгая проверка

- [x] 3.1 `stage-3-change-step-requirements.ts`: четыре заголовка delta, WHEN/GIVEN и THEN, предел 500 символов для текста требования
- [x] 3.2 Тест на эти пояснения

## 4. Проверки

- [ ] 4.1 `npm run typecheck`, `npm run lint`, `npm test`, `npm run spec:check`
- [x] 4.2 `openspec validate align-openspec-toolchain --strict` на 2.2.0
