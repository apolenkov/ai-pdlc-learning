# published-text-check Specification

## Purpose

Проверка опубликованного сайта и репозитория на внутренние имена по отпечаткам, которые лежат вне репозитория.

## Requirements

### Requirement: Internal names are checked from a private fingerprint file

Репозиторий SHALL NOT хранить отпечатки внутренних имен. `scripts/check-published-site.ts` SHALL читать их из файла вне репозитория: путь из `CORP_GUARD_FINGERPRINTS`, иначе `~/.config/customdev-learning/internal-names.sha256`, по одному SHA-256 в строке. Найденный файл SHALL проверяться всегда, в том числе при `CORP_GUARD_STOPLIST=none`. Пустой файл и строка, не похожая на SHA-256, SHALL ронять проверку. Сообщения SHALL NOT содержать отпечатки.

#### Scenario: The built site carries a listed word

- **GIVEN** файл отпечатков содержит SHA-256 выдуманного слова
- **WHEN** это слово есть в текстовом файле собранного сайта
- **THEN** проверка падает и называет файл сайта

#### Scenario: A film text that a local build leaves out

- **GIVEN** pre-push хук собирает сайт без роликов
- **WHEN** любой отслеживаемый текстовый файл репозитория содержит слово из файла отпечатков
- **THEN** проверка падает и называет этот файл

#### Scenario: No fingerprint file

- **GIVEN** файла отпечатков нет и `CORP_GUARD_STOPLIST` не равен `none`
- **WHEN** запускается проверка
- **THEN** она падает и объясняет, где ждет файл и как отключить проверку имен

#### Scenario: Explicit opt-out

- **GIVEN** файла отпечатков нет и `CORP_GUARD_STOPLIST=none`
- **WHEN** запускается проверка
- **THEN** она сообщает, что имена не проверялись
- **AND** остальные проверки опубликованного сайта выполняются
