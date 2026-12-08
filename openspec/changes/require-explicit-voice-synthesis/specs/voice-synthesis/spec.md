## ADDED Requirements

### Requirement: Paid synthesis is opt-in

`video/voice-landing.mjs` и `video/voice-intent.mjs` SHALL NOT вызывать `elevenlabs-key` и `curl`, пока не передан `--synthesize` или `--force`. Все проверки обоих правил SHALL идти по всем выбранным роликам до первой записи и первой внешней команды, с любыми флагами. Проверка восстановленных исходников SHALL идти раньше, и `--synthesize` SHALL NOT ее отменять.

#### Scenario: Synthesis is requested

- **GIVEN** у блока нет пары
- **WHEN** генератор запущен с `--synthesize`
- **THEN** он доходит до проверки доступа к сервису синтеза

### Requirement: A missing block stops an unflagged run

Без `--synthesize` и `--force` генератор SHALL завершиться с ненулевым кодом до первой записи, если у блока выбранного ролика нет пары mp3 и alignment в `assets/vo-v3` (у `voice-intent.mjs` — и в `assets/vo-v3/raw`). Это SHALL действовать и там, где блок можно получить бесплатно: копией из другого ролика или из сырой записи. Сообщение SHALL называть ролик, блоки и флаг.

#### Scenario: A block is missing

- **GIVEN** у ролика нет пары блока в `vo-v3`
- **WHEN** генератор запущен без `--synthesize` и `--force`
- **THEN** код выхода не 0, названы ролик, блок и `--synthesize`
- **AND** внешние команды не вызваны, файлы не изменены

#### Scenario: Everything is on disk

- **GIVEN** все пары на месте и сцены совпадают с блоками
- **WHEN** генератор запущен без флагов
- **THEN** сборка идет без обращения к `elevenlabs-key` и `curl`

### Requirement: Reworked scenes are not overwritten silently

Без `--overwrite-scenes` или `--force` генератор SHALL завершиться с ненулевым кодом до первой записи, если файл сцены в `assets/vo` существует и отличается от блока в `assets/vo-v3`, блока нет или запуск создаст блок заново (у `voice-intent.mjs` — и когда нет только сырой записи). mp3 SHALL сравниваться побайтно, alignment — после разбора JSON. Отсутствующий файл сцены расхождением не является. Сообщение SHALL называть ролик, сцены и флаг.

#### Scenario: A scene was re-voiced

- **GIVEN** `scene-03` отличается от `block-3`
- **WHEN** генератор запущен без `--overwrite-scenes`, в том числе с `--synthesize`
- **THEN** код выхода не 0, названы ролик, сцена 3 и `--overwrite-scenes`, файлы не изменены

### Requirement: Planning modes need no voice-over

`--dry`, `--help` и `--selftest` (у `voice-landing.mjs`) SHALL работать без файлов озвучки.

#### Scenario: Dry run in a fresh clone

- **GIVEN** озвучка не скачана
- **WHEN** запускается `--dry`
- **THEN** план печатается и код выхода 0
