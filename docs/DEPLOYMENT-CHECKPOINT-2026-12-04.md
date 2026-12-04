# USERDIE Digital — контрольная точка публикации 2026-12-04

**Репозиторий:** https://github.com/userdie-foundation/userdie-digital  
**Основная ветка:** `main`  
**Проверенный commit:** `a423beaeb80e42bf175ef1bd59ce63dd450b9802`

## 1. Объединение PR #107

PR #107 — [feat: integrate protected server task queue in workspace UI](https://github.com/userdie-foundation/userdie-digital/pull/107) — объединён в `main` методом squash.

- Merge commit: `a423beaeb80e42bf175ef1bd59ce63dd450b9802`.
- Изменён один файл: `website/prototype/workspace-api.js`.
- В интерфейс рабочего пространства добавлена отдельная панель серверной очереди задач.
- Управление статусом показывается только при серверном `canUpdateStatus: true`; сервер повторно проверяет каждое изменение.
- Локальные демонстрационные задачи остаются отделены от серверных записей.
- При пустом API origin очередь остаётся отключённой и не должна обращаться к API.

## 2. CI и публикация

На commit `a423beaeb80e42bf175ef1bd59ce63dd450b9802` подтверждено:

- Public repository security check — run [#1011](https://github.com/userdie-foundation/userdie-digital/actions/runs/47417832380), conclusion `success`.
- Website quality/security check-runs: HTML/accessibility/inline JS, secret scan, build, scan и robots — `success`; CodeQL завершён в рамках того же run (проверить итоговый conclusion при следующем аудите, если статус ещё выполнялся в момент записи).
- Deploy public website — run [#523](https://github.com/userdie-foundation/userdie-digital/actions/runs/47417832452), conclusion `success`.
- Deploy job завершил шаг Deploy to GitHub Pages успешно.

Публикация GitHub Pages подтверждена на уровне workflow. Отдельная ручная визуальная приёмка сайта на физических мобильных и настольных устройствах не выполнялась и не заявляется.

## 3. Границы подтверждения

Объединение UI не означает, что production backend, API origin, PostgreSQL или реальные данные подключены. Серверный API и рабочее окружение требуют отдельного deployment/acceptance. DNS, MX, production secrets, рабочая база и hosting-конфигурация не менялись.

## 4. Следующие действия

1. Провести ручную визуальную приёмку публичного сайта и workspace на мобильном и настольном экранах.
2. Проверить безопасное поведение отключённой API-конфигурации: отсутствие сетевых запросов при пустом API origin.
3. Отдельно подтвердить backend deployment и staging-интеграцию до заявления о готовности серверной очереди к реальной эксплуатации.
4. Сохранить governance hold PR #100 до выполнения ранее установленных требований к ролям, scopes, disclosure policy, KPI/SLA и staging acceptance.

## 5. Неизменные решения управления

- Не включать обязательное независимое одобрение PR: это требование ранее отключено по решению владельца.
- Не менять DNS/MX, production secrets, рабочую БД и hosting без отдельного решения.
- Не считать CI или merge заменой ручной и runtime-приёмки.
