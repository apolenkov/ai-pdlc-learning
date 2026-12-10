# Как исполняем

## Границы набора

Дубль считается общим, если одинаковые по SHA-256 файлы лежат в двух и более роликах или в ролике и
`_shared`. В набор входят:

| Категория | Источник после переноса |
| --- | --- |
| Инструменты `film/tools/*` | `video/_shared/tools/` |
| Поддержка `kit/*` (css, js, README) | `video/_shared/kit/` |
| Словари `terms.json` | `video/_shared/terms/` + `terms-films.json` |
| Шрифты | `video/_shared/assets/fonts/` |
| GSAP | `video/_shared/assets/gsap/gsap.min.js`, `video/_shared/assets/gsap-landing-pdlc/gsap.min.js` |
| Скетчи | `video/_shared/sketches/` + `sketch-sets.json` |
| `hyperframes.json` | `video/_shared/film/hyperframes.json` |
| `AGENTS.md`, `CLAUDE.md` | `video/_shared/film/` |

## Исключения

- `film/assets/vo*` — входы ролика и содержимое релиза `media-v1`.
- `film/kit/kit.js` — порождаемый вариант опубликованной копии, проверяется `build-kit.mjs`.
- `film/kit/sketches.js` — порождаемый файл `build-sketches.mjs`.
- `meta.json`, `package.json`, `.gitignore`, `pilot-en/scenes.json`, `compositions/*.meta.json` —
  настройки конкретного проекта HyperFrames, вместе меньше 20 КБ.

## Материализация

`sync.mjs` читает манифесты `film-files.json` (состав ролика), `sketch-sets.json` и `terms-films.json`,
копирует источник в ролик и сообщает о расхождениях. Копии перечислены в `.gitignore`; `git status`
после `npm run video:prepare` чист. Проверка `sync.mjs --check` не требует копий на чистом клоне: она
сравнивает только то, что уже материализовано, и отдельно печатает число неготовых файлов.
Копия, выпавшая из манифеста (например, скетч после правки `sketch-sets.json`), считается
устаревшей: `prepare` её удаляет, `--check` падает и называет ролик и файл. Подготовка ведёт учёт
разложенных копий в `video/.prepared-files.json` (при обновлении читает прежний учёт из
`.cache/video-shared.json`) и удаляет только их, поэтому неотслеживаемые файлы
автора (новый скетч или шрифт) остаются. Отслеживаемые Git варианты `EXCEPT` не удаляются. Вне
Git-клона, где `git ls-files` не отвечает, `prepare` и `--check` отказывают, ничего не удаляя.

При очистке `.cache` учёт остаётся рядом с роликами. Смена регистра в имени отслеживаемого
файла сохраняет локальные правки и на нечувствительной к регистру файловой системе. Если учёта
никогда не было, происхождение файла неизвестно. При первом запуске подготовка помечает для сборщика оставшиеся вне манифеста
неотслеживаемые SVG, совпадающие с общим исходником на диске или в доступной истории Git. Эти файлы остаются на диске.
Сборщик пропускает помеченный файл, пока совпадает его SHA-256. Правка такого SVG и новые
авторские скетчи попадают в сборку без `git add`.

## Проверка

1. `node video/_shared/dedupe.mjs --check` — ноль дублей согласованного набора по Git-индексу.
2. `node video/_shared/sync.mjs --check`, `node video/_shared/build-kit.mjs --check` — копии совпадают.
3. Для каждого ролика `node tools/build-sketches.mjs` после подготовки не меняет `kit/sketches.js`.
4. `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build:site`.
