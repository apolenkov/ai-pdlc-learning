# ai-pdlc-learning

[![License: MIT](https://img.shields.io/github/license/apolenkov/ai-pdlc-learning)](LICENSE)
[![checks](https://github.com/apolenkov/ai-pdlc-learning/actions/workflows/checks.yml/badge.svg)](https://github.com/apolenkov/ai-pdlc-learning/actions/workflows/checks.yml)
[![pages](https://github.com/apolenkov/ai-pdlc-learning/actions/workflows/pages.yml/badge.svg)](https://github.com/apolenkov/ai-pdlc-learning/actions/workflows/pages.yml)

An open course on requirements analysis with AI agents. An analyst learns to turn a business request into
checkable requirements kept in Git, with Markdown, GitLab, spec-driven development (SDD) and OpenSpec.
One fictional product runs through the whole course: a credit calculator.

[Open the course: English · Русский · עברית](https://apolenkov.github.io/ai-pdlc-learning/) · [По-русски ↓](#по-русски)

![From a customer request to checkable requirements in Git and OpenSpec](docs/media/demo.gif)

<sub>The demo shows the Russian pages. The course is also in English and Hebrew.</sub>

## One worked example

| | |
|---|---|
| Request | After invalid input the customer still sees the old payment. Add a "Clear" button, explain errors, allow the term in years. Leave the formula unchanged. |
| What the analyst writes | An Intent: the problem, the outcome, the boundaries (formula, fees and other bank systems stay out) and the answers agreed with the initiator. |
| How it is accepted | 120,000 ₽ at 0% for 12 months gives 10,000 ₽. Changing the term to 1.5 months removes the old payment and shows a message by the field. Reset restores the initial values. Two years and 24 months give the same term. |

Read it in full: [request and answers](docs/pages/sdlc-development/guides/examples/credit-calculator-intents/request-and-answers.en.md) → [worked Intent](docs/pages/sdlc-development/guides/examples/credit-calculator-intents/intents/clear-calculation-result.en.md).
The calculator itself ships with the course, with unit tests and mutation testing.

## Try it

Needs Node.js from `.nvmrc` (26.12) and npm.

```sh
npm ci
npm run build:site    # writes dist/site
npm run preview       # http://127.0.0.1:4177/ai-pdlc-learning/
npm test              # needs Chrome or Chromium, ffmpeg, gitleaks, Python 3: see CONTRIBUTING.md
```

## How it is built

```text
docs/pages/sdlc-development/     HTML, CSS and TypeScript of the course, written in Russian
        │
        │  npm run build:site    TypeScript run directly by Node, no site framework
        ▼
dist/site/                       English (root), /ru/ and /he/ pages; English and Hebrew come from
        │                        phrase catalogs in scripts/i18n/; films are pinned by SHA-256
        │                        to the media-v1 release
        ▼
checks on every pull request ──► GitHub Pages, published from main only
```

## Quality gates

| Check | Pull request (`checks`, `pages`, `pr-title`) | Local pre-push hook |
|---|---|---|
| ESLint, Prettier, TypeScript (strict) | yes | yes |
| Module boundaries (dependency-cruiser) | yes | yes |
| OpenSpec specs (`openspec validate --strict`) | yes | yes |
| 1,100+ tests (build, calculator, hooks, text and layout of the pages in headless Chrome); coverage floor 72% lines, 78% branches | yes | yes |
| Secrets in history and tree (gitleaks), `npm audit` (high) | yes | yes |
| Commit messages (commitlint, Conventional Commits) | yes, and the pull request title | yes |
| Mutation testing (Stryker): calculator, build output guard, course map | yes | yes |
| Built site: no outside requests, no internal names | yes, requests only | yes |
| Films on the built pages match their manifests | yes | no |

## How this project was made

The maintainer (the owner in the decision records) sets the work and merges every pull request: all 31 pull
requests merged up to `946a320` were merged from the maintainer's account
(`gh pr list --state merged --limit 100 --json mergedBy` lists them; later ones are not counted). Three of the four
[decision records](docs/decisions/) are marked as accepted by the owner, with a date. Coding agents write
code and documents together with the maintainer. At commit `946a320` (2026-12-06), 42 of the 71 commits
on `main` carry a `Co-Authored-By: Claude` trailer. The trailer shows participation, not a share of the
code, so this text gives no share. Codex is named in the messages of three commits (`49b56de`, `008f9f1`,
`dff858b`); no commit carries a Codex trailer.

Since 2026-11-25 (#1, `d8cc8b2`) only merges of pull requests reach `main`; #1 to #32 are numbered, 31 merged,
one closed without merging. Since 2026-12-06 (#29, `6b13237`) the `checks` workflow runs the source checks on
every pull request and `pr-title` checks its title.

The [review rules](REVIEW.md) ask for a reviewer separate from the author of the change, in a fresh context, and for
a model from another family when a model wrote the change. GitHub holds no review or comment on the merged
pull requests, so it does not show who reviewed what. Some change records list a review as a task, for example Codex in
[landing-route-film](openspec/changes/archive/2026-11-23-landing-route-film/tasks.md).

Decisions are recorded in [docs/decisions/](docs/decisions/). Three changed the direction of the project:

- [2026-10-10](docs/decisions/2026-10-10-open-learning-public-boundary.md), accepted by the owner: all
  learning material is open and team material stays in a private repository. This repository follows from it.
  Its public history starts on 2026-11-23 with one commit of 5,193 files (`996bc80`); the earlier history
  lives in private repositories and is not public.
- [2026-10-15](docs/decisions/2026-10-15-blocking-quality-gates.md): checks run automatically and a failure
  fails the CI run. On 20 and 27 October 2026, in GitLab before this repository was public, they moved from CI to
  a local pre-push hook. On 2026-12-06 they came back to CI as GitHub Actions workflows, because the hook does not run for a web-editor edit,
  a fork or `git push --no-verify`.
- [2026-11-24](docs/decisions/2026-11-24-help-reference-in-course.md), accepted by the owner: the help pages
  (roles and glossary) are generated in this repository, not in a private one.

What did not go well. The first 19 commits on `main` (2026-11-23 and 2026-11-24) were pushed straight to
`main`, before the first pull request. Until 2026-12-06 a pull request ran only the `pages` workflow
(the site build and the checks of the built pages); the other checks ran in the local hook, which a web-editor
edit, a fork or `--no-verify` skips.

## What else is here

- `openspec/`: requirements for this repository, as accepted specs and change proposals. The course teaches this method, and the repository follows it. The change folders are working records, kept as they were written: they name internal task numbers, the models that did the work and the maintainer's local paths. One accepted spec also cites the task it came from.
- `docs/decisions/`: architecture decision records, with an English index.
- Some files mention `customdev`, the name of a private team repository where the course lived before it was published. The build has a second navigation mode for it (`COURSE_NAV=customdev`), and the reading-progress keys in localStorage keep that prefix so learners keep their progress.
- `AGENTS.md` and `skills/`: instructions and skills for the AI coding agents that the course shows at work.
- `standards/sdlc-analysis-standard/`: the analyst workspace standard and its checks.
- `video/`: sources of the course films, frozen with the published films; their briefs and notes are the agents' working files and may name task numbers and local paths. The mp4 files and voice-over are in the [media-v1 release](https://github.com/apolenkov/ai-pdlc-learning/releases/tag/media-v1).

MIT [license](LICENSE). Third-party code keeps its own license: GSAP is named with its license text in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); the fonts and icons in `video/` have their license files beside them; see [docs/BOUNDARIES.md](docs/BOUNDARIES.md).
How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md).

## По-русски

Курс «Учебный маршрут анализа»: путь аналитика от запроса бизнеса к проверяемым требованиям в Git.
Markdown, Git, GitLab, SDD и OpenSpec на одном учебном примере — кредитном калькуляторе.

[Открыть курс](https://apolenkov.github.io/ai-pdlc-learning/) · [Исходники на GitHub](https://github.com/apolenkov/ai-pdlc-learning)

### Что здесь

```text
docs/pages/sdlc-development/     исходники сайта курса (HTML, CSS, TS), единственный источник
├─ guides/                       учебный маршрут: введение, С1–С4, практикум, гайд Git и Markdown
│  ├─ guide-stages.ts            тексты и шаги всех гайдов (данные)
│  ├─ guide-data.ts              отрисовка гайдов в браузере
│  ├─ assets/ examples/          снимки экрана и учебные примеры
│  └─ metarepository.md + metarepository/01-steps.md  техническое руководство по метарепозиторию (текст собирается из двух файлов)
├─ examples/credit-calculator.*  исходная версия учебного калькулятора
├─ corporate-resources.html      системы и инструменты, нужные на этапах курса
├─ harness-levels.html           ступени harness и Dark Factory (от базы к фабрике)
└─ analytics-process-sdd.html    обзор SDD и OpenSpec в 7 слайдах
standards/sdlc-analysis-standard/  стандарт и шаблоны рабочей папки аналитика
skills/setup-analysis-workspace/   учебный навык подготовки рабочего места
skills/course-video/              правила производства роликов курса
video/                           исходники роликов: сцены, раскадровки, субтитры; озвучка и mp4 вне Git
scripts/                         сборка сайта, предпросмотр, проверки и их тесты
openspec/                        требования к самому репозиторию: принятые спецификации и изменения
docs/decisions/                  архитектурные решения (ADR)
docs/COURSE-RULES.md              правила оформления курса (проверки в npm test)
AGENTS.md                        правила для ИИ-агентов, которые правят репозиторий
dist/                            результат сборки (в Git не попадает)
```

Исходники и результат сборки разделены: сборка только читает исходники и пишет в `dist/site`.

### Быстрый старт

Нужен Node.js из `.nvmrc` и npm.

```sh
npm ci
npm run build:site    # собирает сайт в dist/site
npm run preview       # http://127.0.0.1:4177/ai-pdlc-learning/
npm test              # тесты сборки, гайдов, калькулятора и стандарта (что нужно, см. CONTRIBUTING.md)
npm run typecheck
```

### Видео

Готовые ролики лежат в [релизе media-v1](https://github.com/apolenkov/ai-pdlc-learning/releases/tag/media-v1).
Имя файла в релизе начинается с первых 12 символов SHA-256. Полная контрольная сумма и размер указаны в `video-manifest.json`.

```sh
npm run video:fetch
npm run build:site
```

Первая команда скачивает ролики без авторизации и проверяет размер и SHA-256. Без локального mp4 сборка скрывает плеер.
Ролик П2 (`block-0a`) в выпуск не вошел. Исходники — в `video/`, озвучка — в релизе (`npm run video:fetch-sources`); записей экрана в Git нет. Правила производства — в [руководстве по видео](skills/course-video/SKILL.md).

### Проверки и публикация

[Workflow checks](.github/workflows/checks.yml) на каждый pull request и на `main` повторяет проверки исходников из хука pre-push.
Это lint, форматирование, типы, границы модулей, OpenSpec, тесты с покрытием, gitleaks, npm audit и три мутационных прогона Stryker.
На pull request commitlint проверяет его коммиты и заголовок. Стоп-лист `corp-guard` и отпечатки имён закрытые: их проверяют только локальные хуки.
[Workflow Pages](.github/workflows/pages.yml) скачивает ролики, собирает сайт и сверяет готовые файлы с манифестами.
Для pull request он проверяет сборку. Из `main` публикует её на [GitHub Pages](https://apolenkov.github.io/ai-pdlc-learning/).
В настройках репозитория для Pages выберите источник GitHub Actions.

### Как посмотреть свою правку

```sh
git switch <ветка вашей правки>
npm ci
npm run build:site
npm run preview       # http://127.0.0.1:4177/ai-pdlc-learning/
```

Остановить — `Ctrl+C`. Если правки не видно, обновите страницу без кэша (`Cmd+Shift+R` / `Ctrl+Shift+R`).

### Ревью курса

Для замечания откройте issue и укажите страницу и шаг. Исправления присылайте через pull request. Что проверять на каждой странице — [docs/review/CHECKLIST.md](docs/review/CHECKLIST.md).

### Как внести правку

1. Сделайте fork проекта на GitHub и ветку от `main`.
2. Правьте исходники в `docs/pages/sdlc-development/`; `dist/` не коммитьте.
3. Запустите `npm test` и `npm run typecheck`, соберите сайт и посмотрите изменённые страницы.
4. Сообщение коммита по Conventional Commits, например `docs(guides): уточнить шаг 3 в С1`.
5. Откройте pull request в `main`. Подробнее — в [CONTRIBUTING.md](CONTRIBUTING.md), правила для ИИ-агентов — в [AGENTS.md](AGENTS.md).

### Генерируемые страницы

Роли и глоссарий правьте в `scripts/help-reference/`. Соберите страницы командой `npm run help:build`,
затем обновите меню командой `npm run site-nav:update`. Карту намерений правьте прямо в
`docs/pages/sdlc-development/intent-maturity-map.html`.

### Что в курс не входит

Командные материалы, корпоративные навыки, внутренние данные и защищённые страницы остаются за [границами публикации](docs/BOUNDARIES.md).

### Как сделан проект

Сопровождающий (в записях решений он назван владельцем) задает работу и сливает каждый pull request: все 31 pull
request, слитые до `946a320`, слиты с его аккаунта
(`gh pr list --state merged --limit 100 --json mergedBy` показывает их, более поздние не считаются). Три из четырех [записей решений](docs/decisions/)
помечены как принятые владельцем, с датой. Код и документы ИИ-агенты пишут вместе с сопровождающим.

На коммите `946a320` (06.12.2026) 42 из 71 коммита в `main` содержат строку `Co-Authored-By: Claude`.
Строка показывает участие, а не долю кода, поэтому долю текст не называет. Codex назван в сообщениях трех
коммитов (`49b56de`, `008f9f1`, `dff858b`), строки Codex в коммитах нет.

С 25.11.2026 (#1, `d8cc8b2`) в `main` попадают только слияния pull request: с #1 по #32 слито 31, один закрыт без
слияния. С 06.12.2026 (#29, `6b13237`) workflow `checks` запускает проверки исходников на каждом pull request,
а `pr-title` проверяет его заголовок.

[REVIEW.md](REVIEW.md) требует, чтобы ревьюер работал отдельно от автора изменения, в свежем контексте, а изменение,
написанное моделью, смотрела модель другого семейства. На GitHub у слитых pull request нет ни ревью, ни комментариев, поэтому там
не видно, кто что смотрел. В некоторых записях изменений ревью стоит задачей, например Codex в
[landing-route-film](openspec/changes/archive/2026-11-23-landing-route-film/tasks.md).

Решения записаны в [docs/decisions/](docs/decisions/). Направление проекта менялось тремя из них:

- [10.10.2026](docs/decisions/2026-10-10-open-learning-public-boundary.md), принято владельцем: весь учебный
  материал открыт, командный остается в закрытом репозитории. Из этого решения вырос этот репозиторий. Его
  открытая история начинается 23.11.2026 одним коммитом на 5193 файла (`996bc80`), более ранняя история лежит
  в закрытых репозиториях и не публикуется.
- [15.10.2026](docs/decisions/2026-10-15-blocking-quality-gates.md): проверки запускаются автоматически и
  краснят прогон CI. 20 и 27 октября 2026 (в GitLab, до открытия репозитория) их перенесли из CI в локальный хук pre-push.
  06.12.2026 вернули в CI как workflow GitHub Actions: хук не срабатывает при правке в веб-редакторе, в fork и при `git push --no-verify`.
- [24.11.2026](docs/decisions/2026-11-24-help-reference-in-course.md), принято владельцем: справочные страницы
  (роли и глоссарий) собираются в этом репозитории, а не в закрытом.

Что не получилось. Первые 19 коммитов в `main` (23 и 24 ноября 2026) ушли прямо в `main`, до первого pull
request. До 06.12.2026 pull request запускал только workflow `pages` (сборку сайта и проверки собранных
страниц), остальные проверки шли в локальном хуке, который правка в веб-редакторе, fork и `--no-verify`
пропускают.
