# course-home Specification

## Purpose
Требования к главной странице курса: полный каталог роликов с целями и аудиторией и честное сравнение процессов ведения требований (Confluence и Markdown/Git).

## Requirements

### Requirement: Complete film catalog on the home page

Главная SHALL показывать все 11 основных роликов и П3+ по существующему маршруту и ветвям: код, каноническое название, длительность из манифеста, цель «После ролика вы сможете…», аудиторию по ролям учебного материала и ссылку на существующий гайд. Наличие MP4 SHALL NOT определять видимость каталога.

Каталог SHALL сохранять порядок и коды: П1, П2, П3, П3+, С1, С2, С3, С4·вступление, С4, С4а, С4б, Д1.

#### Scenario: Follow the catalog in course order

- **WHEN** читатель проходит строки каталога сверху вниз
- **THEN** после П3 идёт П3+, после С4 — обе ветви С4а и С4б, а завершает каталог Д1; коды соответствуют этому порядку

#### Scenario: Read the catalog without video files

- **WHEN** сайт собран без скачивания MP4
- **THEN** главная и offline ZIP содержат 12 записей с доступными ссылками на тексты гайдов

#### Scenario: Read on desktop and phone

- **WHEN** главная открыта на ширинах 1440 и 390
- **THEN** код, название, длительность, цель, аудитория и ссылка читаются без обрезки, наложения и горизонтальной прокрутки

### Requirement: Honest comparison of requirement workflows

Раздел SHALL различать человеческое согласование ФС, историю изменений, ревью конкретных правок, связь требований с кодом и тестами, CI и работу агентов. Он SHALL признавать историю и сравнение версий Confluence, возможные интеграции/API и необходимость настройки GitLab/CI и связей; не обещать качество требований от формата или наличия подписи.

#### Scenario: Choose a process for an approved FS

- **WHEN** читатель сравнивает Confluence с цепочкой согласования и Markdown/Git
- **THEN** видно, что согласование подтверждает решение людей, а связь с реализацией требует отдельных доказательств и настройки в любом инструменте

### Requirement: CE approvals do not enforce the course acceptance rule

Раздел SHALL указывать, что в GitLab CE одобрения MR необязательны и не блокируют слияние. Правило одобрения SHALL быть ограничено сценарием курса и ручной проверкой техлида, а не представлено гарантией платформы или универсальным правилом.

#### Scenario: Separate CE approval from a merge gate

- **WHEN** читатель сопоставляет кнопку Approve в GitLab CE со строгой цепочкой согласования ФС
- **THEN** видно, что одобрение само не блокирует слияние, одобрение последней версии в сценарии курса сверяет техлид вручную, а наличие блокирующей цепочки Confluence нужно подтвердить для конкретной установки

### Requirement: Commit identity does not prove review

Раздел SHALL различать точную версию по ссылке на коммит и доказательство проверки именно этой версии людьми.

#### Scenario: Check approval after new commits

- **WHEN** после одобрения в GitLab CE добавлены новые правки
- **THEN** читатель понимает, что техлид вручную сверяет одобрение последней версии перед слиянием

### Requirement: Confluence approval controls depend on the installation

Возможность обязательной цепочки согласования Confluence SHALL быть условной и зависеть от проверенных настроек, редакции и расширений конкретной установки.

#### Scenario: Assess a blocking approval workflow

- **WHEN** сравнивается строгая цепочка Confluence с необязательными одобрениями GitLab CE
- **THEN** раздел не обещает наличие такой цепочки в непроверенной установке Confluence

### Requirement: Fourth preparation guide
The course SHALL publish preparation guide four from the tracked metarepository Markdown, with a shared route, accessible distinct icon, and names from the course registry.

#### Scenario: Read the fourth preparation guide
- **WHEN** a learner follows preparation after SDD and OpenSpec
- **THEN** the map and guides 1–3 link to `p4-metarepository.html`, its route selects the fourth preparation node, and its next step is the first practice guide
- **AND** the old `metarepository.html` address preserves anchors when forwarding to the new guide
- **AND** no video is required for the new guide

#### Scenario: Read on a phone
- **WHEN** a learner reads the guide or map at 390 pixels wide, at rest or after scrolling
- **THEN** content and navigation remain readable without page overflow or overlap

### Requirement: Unified lifecycle names
The course SHALL name the model PDLC and its seven stages Намерение и план, Анализ требований, Архитектура и дизайн, Реализация, Тестирование, Выпуск, Наблюдение from the course registry.

#### Scenario: Explain the lifecycle
- **WHEN** the learner reads the course introduction
- **THEN** its lifecycle names match the registry and are distinct from the numbered practice steps
