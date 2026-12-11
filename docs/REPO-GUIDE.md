# Руководство по репозиторию

## Структура и источники

- Исходники сайта: `docs/pages/sdlc-development/`. Тексты гайдов — `guides/guide-stages.ts`, отрисовка — `guides/guide-data.ts`.
- `dist/` — только результат сборки, не правится вручную и не коммитится. `guides/metarepository.html` не существует в исходниках:
  страница строится из двух файлов: `guides/metarepository.md` и `guides/metarepository/01-steps.md`.
- Карта курса на `guides/intent.html` тоже не в странице: между пустыми маркерами `<!-- course-map:start/end -->`
  сборка вставляет генерируемую часть `guides/intent/course-map.html` (пишет `scripts/course-map.ts --write`),
  чтобы страница оставалась ниже лимита agent-size-guard. Правьте страницу, часть не трогайте.
  Так же устроена карта на `guides/index.html`: часть `guides/index/course-map.html`.
- Большие страницы (`guides/index.html`, `corporate-resources.html`, `intent-maturity-map.html`,
  `analytics-process-sdd.html`) — каркас и части: маркер `<!-- page-part: имя -->` в каркасе сборка заменяет
  файлом `<страница>/имя` без одного завершающего перевода строки. Правьте каркас или часть; выросшую часть
  делите на две. Каждый HTML-исходник и каждая часть — не больше 20 000 байт (тест `scripts/page-parts.test.ts`).
  Тесты читают страницу целиком через `readPageSource` из `scripts/page-parts.ts`, не каркас.
- Роли и термины правьте в `scripts/help-reference/`. Затем запустите `npm run help:build`, чтобы обновить `roles.html`, `glossary.html` и их части.
- Тексты шагов учебников лежат в `guides/content/*.ts`: один модуль на шаг, модуль этапа собирает шаги.
  Модуль не больше 20 000 байт (лимит agent-size-guard, тест `scripts/guide-content-size.test.ts`):
  выросший шаг выносите в новый модуль, крупный рисунок или длинное поле шага — в свой файл.
- Стили guides правятся в частях `guides/learning-enhancements/*.css`: `learning-enhancements.css` собирается
  из них и в дереве исходников его нет; новый файл-часть добавляйте в `scripts/learning-enhancements-css.ts`
  и в `guideOrder` теста `scripts/stylesheet-part-order.test.ts`.
- Общая навигация задаётся в `scripts/site-navigation-contract.ts`. После изменения запустите
  `node --experimental-strip-types scripts/update-site-navigation.ts`.
- Прежние MP4 уроков и главной сборка скачивает и сверяет, но на сайт не кладёт: плееры открывают ролики курса
  (`scripts/replaced-films.ts`).
- Маршруты сайта перечислены в `scripts/pages-route-manifest.ts`, ресурсы гайдов — в `scripts/guide-content.ts`.
  Новая страница или файл, которых нет в этих списках, не попадут в сайт: сборка и тесты это проверяют.

- Ролики: исходники в `video/block-*`; озвучка и mp4 вне Git, в GitHub Release `media-v1` (sha256 — в `sources-manifest.json` и `video-manifest.json`). Озвучку на место кладет `npm run video:fetch-sources`. Общие файлы роликов лежат один раз в `video/_shared`; перед открытием или сборкой ролика выполните `npm run video:prepare` (копии не коммитятся), проверка — `npm run video:check`. Не коммитьте mp4, озвучку и рендеры;
  правила производства — `skills/course-video/SKILL.md`.
- Ролик с полем `"delivery": "hls"` в `course-film.json` сборка отдаёт как одну картинку и две звуковые дорожки,
  нарезанные из той же пары MP4 без перекодирования (`scripts/course-film-hls.ts`, нужен `ffmpeg`).

## Источник курса и закрытая сборка

Тексты курса правят только здесь: гайды в `docs/pages/sdlc-development/guides/content/`,
`metarepository.md` с `metarepository/`, `guide-stages.ts`, общий тип `scripts/learner-guide-types.ts`
и шаблоны `standards/sdlc-analysis-standard/templates/`. Закрытая сборка
`ai-pdlc-learning-build` (после переноса — `ucr-workspace/course-build`) держит зеркало этих
путей, а не вторую ручную копию.

```sh
# в закрытой сборке: обновить зеркало и записать манифест
npm run course:sync
# проверить, что зеркало совпадает с манифестом и источник не ушёл вперёд
npm run course:check
```

`course-source.json` в сборке хранит коммит источника, число файлов и SHA-256 дерева зеркала.
`npm test` и workflow `pages` сборки падают, если зеркало правили вручную или источник ушёл
вперёд. Сайт публикуется только из этого репозитория; причина и границы решения —
[ADR 2026-12-11](decisions/2026-12-11-single-course-source.md).

## Рабочие копии и навыки OpenSpec

- Храните рабочие копии в `.worktrees/<ветка>` внутри репозитория. Этот каталог указан в `.gitignore`. Не создавайте рабочие копии в `/tmp`.
- После слияния удаляйте worktree и ветку. Незавершённую работу сохраняйте в коммите.
- Команда `openspec init --tools codex,claude --scope project` восстанавливает в рабочей копии маршрутизатор `openspec`, навыки `openspec-*` в `.agents/skills/` и ссылки в `.claude/skills/`. Не добавляйте их в Git.

## Команды

Для сборки и проверки сайта из исходников нужен Node.js 26 или новее.

```sh
npm ci
npm run build:site
npm run preview
npm test
npm run typecheck
```

Перед завершением работы запустите `npm test` и `npm run typecheck`. Хуки Git (`lefthook`) не обходите.
