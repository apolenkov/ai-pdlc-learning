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
