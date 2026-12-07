# course-header Specification

## Purpose

Задаёт проверяемое поведение адаптивной навигации курса и воспроизводимого источника сгенерированных страниц.

## Requirements

### Requirement: Phone header leaves space for course content
The course navigation SHALL preserve the approved CustomDev compact layout and keyboard disclosure behavior.

#### Scenario: Read a course page on a phone
- **WHEN** a page with global navigation is opened at a viewport width of 320 or 390 pixels
- **THEN** the collapsed navigation bottom is at most 64 pixels from the viewport top, controls remain reachable, and the page has no horizontal overflow

#### Scenario: Read the slide position in the collapsed deck header
- **WHEN** the analytics deck is opened on a phone with More closed
- **THEN** the complete slide counter remains visible without clipping, and secondary slide commands remain available through More

#### Scenario: Close the expanded menu with a keyboard
- **WHEN** a reader opens More, focuses a menu destination and presses Escape
- **THEN** the menu closes, aria-expanded is false, and focus returns to More

### Requirement: Generated course sources are reproducible
Generated HTML SHALL be updated only by the course reference generator (`npm run help:build`) and the course navigation updater.

#### Scenario: Build the accepted source
- **WHEN** the course is built from the committed exported source
- **THEN** the build writes only generated output and leaves tracked source unchanged

#### Scenario: Rebuild the reference pages
- **WHEN** a contributor runs `npm run help:build` and then `npm run site-nav:update` on a clean checkout
- **THEN** `roles.html` and `glossary.html` come out byte for byte as committed and `git status` stays clean

### Requirement: Шапки и маршрут курса при ширине 1440 px

На ширине 1440 px курс ДОЛЖЕН (SHALL) показывать один текущий кружок и название шага в том же ряду. В шапке каждого курса и четвёртой подготовки виден результат обучения.

#### Scenario: Ученик открывает раздел подготовки по Git

- **WHEN** ученик переходит из оглавления или другого урока
- **THEN** номер в ссылке, ID раздела и видимый номер совпадают для всех 14 разделов

#### Scenario: Повторная приёмка страницы при ширине 1440 px

- **WHEN** проверяющий открывает страницу по тегу пакета K-1 задачи TASK-904
- **THEN** шапка, подсказки и элементы управления соответствуют критерию тега либо отчёт указывает противоречащее ему требование курса

### Requirement: Переходы и подсказки в учебном маршруте

Курс ДОЛЖЕН (SHALL) сохранять порядок переходов между уроками и показывать подсказку о подготовке отдельно от ссылки назад.

#### Scenario: Ученик открывает шаг 1 курса о намерении

- **WHEN** ученик читает карточку, а затем открывает урок
- **THEN** карточка называет подготовку по Git и две необязательные части, а обе ссылки назад в уроке ведут на четвёртую подготовку

### Requirement: Вёрстка учебных примеров при 1440 px

Курс ДОЛЖЕН (SHALL) показывать текст и элементы управления из пакета K-2 в состояниях, описанных в ведомости TASK-904.

#### Scenario: Проверяющий повторяет состояние кадра

- **WHEN** проверяющий открывает страницу и повторяет действия для тега
- **THEN** текст, схема и навигация соответствуют критерию тега либо отчёт объясняет расхождение со ссылкой на исходный fix
