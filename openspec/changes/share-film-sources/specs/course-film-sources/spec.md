## ADDED Requirements

### Requirement: Shared film files have one source

Репозиторий SHALL хранить байтно одинаковые общие файлы роликов только в `video/_shared`. Копии в
`video/<ролик>/film/` SHALL NOT отслеживаться Git; их материализует `video/_shared/sync.mjs`
(`npm run video:prepare`) из источника и манифестов `sketch-sets.json` и `terms-films.json`.

#### Scenario: Fresh clone

- **GIVEN** рабочая копия без материализованных общих файлов
- **WHEN** выполняется `npm run video:prepare`
- **THEN** каждый ролик получает свои инструменты, поддержку `kit`, шрифты, GSAP, скетчи, словарь и
  `hyperframes.json`
- **AND** `git status` не показывает изменений

#### Scenario: A shared file is edited only in one film

- **GIVEN** копия общего файла в ролике отличается от источника в `video/_shared`
- **WHEN** выполняется `npm run video:check`
- **THEN** проверка падает и называет ролик и файл

### Requirement: The agreed set has no tracked duplicates

`video/_shared/dedupe.mjs` SHALL проверять Git-индекс и падать, если в согласованном наборе есть два
отслеживаемых файла с одинаковым SHA-256. Согласованный набор, исключения и числа до/после SHALL быть
записаны в `video/_shared/SHARED.md`.

#### Scenario: A duplicate comes back to the index

- **GIVEN** одинаковый файл добавлен и в `_shared`, и в ролик
- **WHEN** запускается `npm test` или `npm run video:check`
- **THEN** проверка падает и называет оба пути

#### Scenario: Generated outputs and voice inputs

- **GIVEN** совпадают порождаемые `kit.js`, `kit/sketches.js` или файлы `assets/vo*`
- **WHEN** запускается проверка дублей
- **THEN** она не считает их нарушением и не требует дедупликации
