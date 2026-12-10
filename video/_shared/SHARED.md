# Общие файлы роликов: один источник

Копии общих файлов роликов лежат в Git один раз — в `video/_shared`. В `video/<ролик>/film/`
их создаёт `npm run video:prepare`; такие копии закрыты в `.gitignore` и не коммитятся.
Проверка `npm run video:check` падает, если копия разошлась с источником или в согласованный
набор вернулся дубль.

## Где что лежит

| Что | Источник | В ролик попадает |
| --- | --- | --- |
| Инструменты `film/tools/*` | `video/_shared/tools/` | как есть, кроме вариантов из `EXCEPT` в `sync.mjs` |
| Поддержка `film/kit/*` (css, js, README) | `video/_shared/kit/` | как есть, кроме вариантов из `EXCEPT` |
| Словари субтитров | `video/_shared/terms.json`, `video/_shared/terms/*.json` | по `terms-films.json` |
| Шрифты | `video/_shared/assets/fonts/` | в `film/assets/fonts/` |
| GSAP | `video/_shared/assets/gsap/gsap.min.js`; вариант landing-pdlc — `video/_shared/assets/gsap-landing-pdlc/gsap.min.js` | в `film/assets/gsap.min.js` |
| Скетчи | `video/_shared/sketches/` | по `sketch-sets.json` |
| `hyperframes.json` | `video/_shared/film/hyperframes.json` | в `film/hyperframes.json` |
| `AGENTS.md`, `CLAUDE.md` | `video/_shared/film/AGENTS.md` | в `film/` роликов `block-*` |

`kit/kit.js` собирает `build-kit.mjs` из `kit/parts/` и вариантов, `kit/sketches.js` — `build-sketches.mjs`
из скетчей. Эти два файла остаются в Git: они воспроизводят опубликованные ролики и проверяются
отдельными тестами.

## Команды

```sh
npm run video:prepare   # материализовать копии из video/_shared
npm run video:check     # сверить копии, kit.js и отсутствие дублей
node video/_shared/dedupe.mjs --json   # числа для этого реестра
```

`sync.mjs --check` не требует копий на чистом клоне: он сверяет только уже созданные файлы и
печатает, сколько ещё не подготовлено.

## Реестр до/после

Замер на `origin/main` 10.12.2026 (коммит `80b9cba`), `video/` в Git:

| Показатель | До | После |
| --- | ---: | ---: |
| Файлов под `video/` | 3 905 | 2 845 |
| Байт в Git | 39 163 895 | 27 642 680 |
| Групп с одинаковым SHA-256 вне `_shared` | 342 | 264 |
| Лишних копий вне `_shared` | 1 472 | 396 |
| Дублей согласованного набора | 84 | 0 |

Убрано из копий роликов 1 133 пути; 68 Git распознал как переименование в `_shared`.
Экономия содержимого — 11 521 215 Б. Остальные 396 лишних копий — документированные исключения
ниже; в согласованном наборе их нет.

Первоначальная опись 09.12 называла 1 347 копий и 15 МБ: она считала другой срез (325 групп,
включая файлы сайта) и до переноса озвучки в релиз. Числа в таблице — замер этого дерева.

## Что не дедуплицируется

| Категория | Групп после | Почему |
| --- | ---: | --- |
| `film/assets/vo-v3/*.alignment.json` и `film/assets/vo/*` | 228 | входы озвучки конкретного ролика, сверяются с `sources-manifest.json` и релизом `media-v1` |
| `film/kit/kit.js` | 4 | порождаемые варианты опубликованных копий, проверяет `build-kit.mjs` |
| `film/kit/sketches.js` | 5 | порождается `build-sketches.mjs` |
| `film/kit/.gitattributes` | 1 | одна метка `linguist-generated` на ролик, создаёт `build-kit.mjs` |
| `film/tools/build-index.mjs`, `make-vtt.mjs` | 5 | варианты инструмента под опубликованный ролик, перечислены в `EXCEPT` |
| `film/kit/components.css` | 1 | вариант для шести landing-роликов, перечислен в `EXCEPT` |
| `pilot-en/*`, `meta.json`, `package.json`, `.gitignore`, `work/`, `course-film/`, `assets/rec/` | 13 | настройки и рабочие файлы конкретного проекта HyperFrames, меньше 40 КБ |

## Приватный `ai-pdlc-learning-build`

В нём тот же набор: 314 групп, 1 426 лишних копий, 14,2 МБ на `origin/main` (`d057eea7`).
Перенос не сделан: открыт PR #42, который меняет `sync.mjs`, `.gitignore` и инструменты. После
его слияния нужна отдельная ветка с тем же переносом.
