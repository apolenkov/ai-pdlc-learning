## Why

`node video/voice-landing.mjs` без флагов отправляет в платный синтез любой блок, у которого нет пары mp3 и alignment в `assets/vo-v3`, а затем копирует `vo-v3/block-N` поверх `assets/vo/scene-NN`. На main `77fb042`: у `landing-overview-long2` нет блоков 9 и 10 (запуск их оплатит), сцены 3, 5–8 отличаются от блоков; у `landing-team-long` отличаются сцены 1–13. `video/voice-intent.mjs` синтезирует недостающие блоки так же, без флага.

## What Changes

- Платный синтез только по явному `--synthesize` (или `--force`, он по-прежнему переозвучивает всё).
- Перезапись сцены, отличающейся от блока, только по явному `--overwrite-scenes` (или `--force`). `--synthesize` сцены не перезаписывает: иначе синтез блоков 9 и 10 у `landing-overview-long2` затер бы переозвученные 3, 5–8.
- Отказ приходит до первой записи и до вызова `elevenlabs-key` и `curl`, называет ролик, блоки или сцены и нужный флаг.
- Проверка в отдельном модуле `video/synthesis-guard.mjs`; тесты с заглушками в `npm test`.

Следствие: на нынешних файлах запуск без аргументов отказывает из-за `landing-overview-long2` и `landing-team-long`. Остальные ролики собираются с `--only=…`.

## Impact

`video/voice-landing.mjs`, `video/voice-intent.mjs`, новые `video/synthesis-guard.mjs` и `.d.mts`, тест в `scripts/`, команды в `video/landing-route/README.md`, `video/landing-overview-sections/README.md`, `video/landing-films-VOICE-PACK.md`.

Не меняется: прямой вызов `tools/voice.mjs <каталог> <id,…>` (блоки называются явно), сами файлы озвучки и манифесты.
