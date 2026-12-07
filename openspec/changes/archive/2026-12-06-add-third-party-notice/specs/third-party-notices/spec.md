## ADDED Requirements

### Requirement: Third-party files in the tree are named with their license

Репозиторий SHALL хранить в корне файл `THIRD_PARTY_NOTICES.md`. Для каждого стороннего кода, чьи файлы лежат в дереве репозитория без файла лицензии рядом, а не приходят через менеджер пакетов, файл SHALL называть код, версию, правообладателя, лицензию с ее текстом и полный список путей к этим файлам. Каждая копия SHALL сохранять свой исходный заголовок с пометкой о лицензии.

#### Scenario: Every tracked GSAP file is listed

- **GIVEN** в дереве есть отслеживаемые файлы `gsap.min.js`
- **WHEN** запускается `scripts/third-party-notice.test.ts`
- **THEN** путь каждого файла назван в списке GSAP файла `THIRD_PARTY_NOTICES.md`
- **AND** каждый путь из этого списка отслеживается git

#### Scenario: A listed path no longer exists

- **GIVEN** список GSAP называет путь, которого нет в дереве
- **WHEN** запускается тест
- **THEN** тест падает и называет путь

#### Scenario: A copy lost its license header

- **GIVEN** отслеживаемая копия GSAP начинается без комментария с `@license`, правообладателем GreenSock и версией, названной в файле
- **WHEN** запускается тест
- **THEN** тест падает и называет файл
