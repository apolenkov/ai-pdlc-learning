## 1. Опись и источники

- [x] 1.1 Посчитать группы дублей `video/` по SHA-256, зафиксировать числа до в `SHARED.md`.
- [x] 1.2 Перенести уникальные шрифты, GSAP, скетчи, `hyperframes.json`, `AGENTS.md`, `CLAUDE.md`,
      словари в `video/_shared`; получить манифесты `sketch-sets.json` и `terms-films.json`.

## 2. Материализация

- [x] 2.1 Расширить `sync.mjs`: все ролики, новые категории, `--check` без требования копий.
- [x] 2.2 Добавить `npm run video:prepare` и `video:check`, закрыть копии в `.gitignore`.
- [x] 2.3 Добавить `dedupe.mjs` и тест: ноль дублей согласованного набора.

## 3. Документация и проверки

- [x] 3.1 Обновить `video/_shared/SHARED.md`, `KIT.md`, `docs/REPO-GUIDE.md`, `skills/course-video/SKILL.md`.
- [x] 3.2 Обновить `THIRD_PARTY_NOTICES.md`: два файла GSAP в `_shared`.
- [x] 3.3 Полные проверки модуля и сборка скетчей всех роликов; числа после — в `SHARED.md`.
- [ ] 3.4 Слить PR после ревью координатора; после слияния архивировать change.
