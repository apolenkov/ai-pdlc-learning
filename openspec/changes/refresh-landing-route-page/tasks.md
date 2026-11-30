## TASK-1068

- [x] Переснять главную `shoot-page.ts` в `video/landing-route/film` и сдвинуть точки камеры сцен 01–05 на смещение разделов.
- [x] Поправить выноски и кольца сцен 01, 02 и 04 под новую страницу.
- [x] Пройти `hyperframes check` пяти сцен, отрендерить сцены и собрать ролик `tools/assemble.sh`.
- [x] Сверить кадры пяти сцен с v1 и постер с кадром 0.
- [x] Обновить `video-manifest.json` и `MEDIA.sha256` через `tools/pin-media.mjs`.
- [x] Удалить черновик `update-landing-route-analysis-scene` и каталог `video/landing-route/recovery/task-956`.
- [x] Развести выноски каждой сцены по времени: следующая появляется после того, как погасла предыдущая; тест в `scripts/landing-route-film.test.ts`.
- [ ] После решения владельца выложить mp4 в релиз `media-v1`.
