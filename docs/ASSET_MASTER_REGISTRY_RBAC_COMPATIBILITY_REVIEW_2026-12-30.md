# USERDIE Digital — проверка совместимости RBAC для мастер-реестра активов

**Дата:** 2026-12-30  
**Статус:** source-level compatibility review; не является аудитом развёрнутой БД или production-среды.  
**Базовый commit:** `69280ab97c78611f26f44dde2e362a19dd675e91`.  
**Связанный blueprint:** `docs/ASSET_MASTER_REGISTRY_IMPLEMENTATION_BLUEPRINT_2026-12-30.md`.

## 1. Вывод

Текущие механизмы аутентификации и scoped grants дают основу для отдельного контура активов, но **не готовы к прямому повторному использованию без уточнения scope enforcement**. В частности, обнаружен конкретный риск межконтурного назначения независимого проверяющего в API аналитических документов.

Ни одна из проверок ниже не подтверждает наличие соответствующих пользователей, grants или runtime DB privileges в реальной среде. Репозиторий содержит код и миграции; фактическая конфигурация staging/production не предъявлена.

## 2. Подтверждённая модель полномочий

### 2.1 Глобальные и scoped grants — разные источники

- Migration 001 создаёт `roles` и legacy `user_roles` — глобальные назначения.
- Migration 006 добавляет `user_role_grants` со scope `program`, `organization`, `contour`.
- Migration 007 добавляет однократный отзыв scoped grant и append-only события `user_role_grant_events`.
- Migration 015 регистрирует role code `asset_valuator`, но само наличие role code не означает, что кому-либо выдан grant.
- `authorization.mjs` использует principal, загруженный сервером; клиентские role/scope поля не являются доверенным источником.

### 2.2 Текущая политика оценки

В `backend/src/security/authorization.mjs` permission `valuation:analyze` разрешает:
- `administrator` с global grant;
- `asset_valuator` с global grant;
- `asset_valuator` с `contour=assets`.

Последний вариант — единственный из перечисленных, который ограничивает полномочие контуром активов. Global grant `asset_valuator` шире и не должен использоваться как эквивалент scoped назначения.

### 2.3 Аналитические документы имеют собственную policy-реализацию

`backend/src/analytical-documents.mjs` независимо определяет `canCreate`, `canReview`, `canReadAll` и `canReadDocument`.

- Global `asset_valuator` проходит `canCreate` независимо от переданного organizational contour и входит в `canReadAll`.
- Scoped `asset_valuator/contour=assets` может создавать/читать документы только контура `assets`.
- Global `independent_approver` допускается для всех контуров.
- Scoped `independent_approver/contour=assets` предусмотрен как активный reviewer grant.

Это не универсальная политика для будущего Asset Master API. Новые routes должны использовать одну проверяемую policy-модель и проверять object scope на каждом действии.

## 3. P1 finding — межконтурное назначение scoped reviewer

**Файлы:** `backend/src/analytical-documents.mjs`, reviewer eligibility при создании документа и helper `canReview(principal)`.

Создание аналитического документа допускает контуры `foundation`, `assets`, `analytics`. Проверка назначаемого reviewer допускает:
- global `independent_approver`; или
- scoped `independent_approver` с `scope_type='contour'` и `scope_id='assets'`.

При этом reviewer eligibility query не сопоставляет scoped grant с `body.organizationalContour`. Следовательно, активный reviewer с полномочием только `contour=assets` может быть назначен на документ другого контура.

Дополнительно helper `canReview(principal)` не принимает контур целевого документа: он возвращает true для global reviewer или reviewer с `contour=assets`. Decision handler проверяет совпадение reviewer ID и pending approval, но сам scope документа не проверяет.

**Риск:** assets-only reviewer может получить назначение и принять решение по документу `foundation` или `analytics`, если его назначили. Это нарушение принципа least privilege и межконтурной изоляции.

**Требуемое исправление до расширения reviewer-потока:**
1. Передавать целевой `organizational_contour` в проверку eligibility.
2. Для scoped reviewer требовать точное совпадение scope и контура объекта при назначении, чтении, выдаче списка и принятии решения.
3. Сохранить global reviewer как отдельный явно назначаемый уровень доступа.
4. Добавить regression tests: assets reviewer → foundation/analytics denied; assets reviewer → assets allowed; global reviewer → разрешённые контуры; revoked grant → отказ.
5. Проверить гонки и отзыв grant между назначением и решением.

До исправления не расширять этот reviewer pattern на мастер-реестр активов и не выдавать assets-only reviewer право на другие контуры.

## 4. P1/P2 — административное назначение contour grants не согласовано

Документ `docs/ROLE_GRANT_ADMINISTRATION_SECURITY_SPEC.md` описывает будущий административный процесс scoped grants и прямо требует отклонять `scope_type=contour` до отдельного внедрения и тестирования. Публичный mutation endpoint для назначения/отзыва grants в текущем коде не подтверждён; миграции предусматривают DB-administered lifecycle.

Одновременно policy и analytical-document service уже используют `contour=assets`. Это означает, что контурное полномочие существует как схема/код, но управляемый и проверяемый жизненный цикл назначения через прикладной интерфейс не завершён.

**Решение:** не создавать временный endpoint и не расширять глобальные роли ради обхода. До реализации контролируемого workflow contour grants остаются закрытой административной операцией; каждый grant требует документированного основания, независимой проверки и записи в существующий аудит.

## 5. Требования к Asset Master Registry

Перед Gate B зафиксировать матрицу, где для каждой команды указаны: роль, тип scope, точный scope ID, состояние записи, separation of duties и audit action.

Минимальный набор:
- `asset_registrar`: draft/create/update только в назначенном asset scope; не утверждает оценку.
- `asset_valuator`: read/evaluate только по явно назначенному asset scope; не меняет права и не утверждает собственную оценку.
- `independent_approver`: получает только точный пакет активов в назначенном scope; не может проверять собственную подачу.
- `auditor`: read-only в явно назначенном scope; без file-control bypass.
- `administrator`: управление назначениями через отдельный audited workflow; global role не является автоматическим правом чтения всех restricted evidence.

Не считать эти имена утверждёнными role codes: это проектная матрица для Gate A. Не добавлять grants и не создавать migration в рамках этого документа.

## 6. Приёмочные тесты перед Gate B

- Нет сессии / inactive account / неизвестный principal → fail closed.
- Клиент подменяет role, scope, actor ID или asset ID → полномочия не повышаются.
- Scoped assets grant не открывает foundation/analytics objects.
- Отозванный grant немедленно перестаёт авторизовывать новые запросы.
- Self-review, self-approval, повторное решение и stale asset version → отказ.
- Reviewer assignment, review decision, evidence access и audit event проверяют один и тот же точный scope.
- Ошибка записи audit event откатывает команду изменения.
- Runtime DB role не владеет schema/table, не может менять/удалять append-only историю или отключать защитные триггеры.
- Интеграционные тесты выполняются на одноразовой изолированной PostgreSQL схеме с non-owner runtime credentials.

## 7. Рекомендуемое решение

**Gate A остаётся открытым.** Сначала согласовать ownership, scope taxonomy и назначение полномочий; исправить/протестировать межконтурную reviewer policy; подтвердить безопасный процесс выдачи contour grants. Только после этого готовить отдельный migration/API PR и staging acceptance.

Этот документ — source-level review. Он не утверждает, что найденный путь эксплуатировался, что реальные данные раскрыты или что production/staging уже существует.
