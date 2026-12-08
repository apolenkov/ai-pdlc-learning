## ADDED Requirements

### Requirement: Film voice-over comes from the media release

Репозиторий SHALL NOT отслеживать файлы озвучки `video/<ролик>/film/assets/vo*/**`, кроме `*.alignment.json`. Для каждого ролика с такой озвучкой дерево SHALL хранить `video/<ролик>/sources-manifest.json` с именем, размером и SHA-256 архива и SHA-256 каждого файла. Адрес опубликованного архива SHALL указывать в релиз `media-v1` и начинаться с первых 12 знаков его SHA-256.

#### Scenario: Voice-over is restored

- **GIVEN** файлов озвучки ролика нет в рабочей копии
- **WHEN** выполняется `npm run video:fetch-sources`
- **THEN** каждый файл из манифеста появляется на месте с тем же SHA-256
- **AND** `git status` не показывает изменений

#### Scenario: Voice-over returns to the index

- **GIVEN** файл озвучки добавлен в индекс
- **WHEN** запускается `npm test`
- **THEN** тест падает и называет файл

### Requirement: Local voice-over work keeps takes

Генератор озвучки SHALL остановиться до синтеза, если у ролика есть `sources-manifest.json`, а перечисленного в нем файла нет на диске, и озвучка не запрошена заново явно. Восстановление SHALL сохранять отличающийся локальный файл рядом под другим именем. После переозвучки `scripts/pack-film-sources.ts` SHALL собирать новый архив и манифест и SHALL NOT загружать архив сам.

#### Scenario: Fresh clone

- **GIVEN** озвучка ролика не скачана
- **WHEN** запускается генератор озвучки
- **THEN** он завершается с ошибкой и называет `npm run video:fetch-sources`

#### Scenario: A new take is on disk

- **GIVEN** локальный файл отличается от манифеста
- **WHEN** выполняется `npm run video:fetch-sources`
- **THEN** прежнее содержимое остается в файле с суффиксом `.local-<12 знаков SHA-256>`

#### Scenario: Sources kept by the author

- **GIVEN** в манифесте ролика нет адреса
- **WHEN** ролик упаковывается заново
- **THEN** адрес не появляется и команда загрузки не печатается
