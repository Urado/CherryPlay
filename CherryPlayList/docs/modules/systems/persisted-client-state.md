# Клиентское состояние: что храним (persist)

Перечень данных, которые **Zustand `persist`** записывает через **`electronStorage`** (localforage → в типичном случае **IndexedDB**). Имена ключей — то, что передаётся как `name` в конфиге `persist` (см. исходники сторов).

За стек и расположение на диске см. **[Архитектура хранения](./storage-architecture.md)**.

**Безопасность:** токен и данные организатора лежат **в открытом виде** (JSON) в профиле Chromium/Electron вместе с остальными данными приложения; шифрования на уровне приложения нет — при компрометации диска или бэкапа профиля возможно чтение этих полей.

---

## Ключи и сторы

| Ключ persist                   | Store / модуль                                                    | Назначение                                          |
| ------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------- |
| `cherryplaylist-auth`          | `useAuthStore` (`authStore.ts`)                                   | Сессия организатора                                 |
| `cherryplaylist-settings`      | `useSettingsStore` (`settingsStore.ts`)                           | Пользовательские настройки приложения               |
| `cherryplaylist-workspaces`    | `useLayoutStore` (`layoutStore.ts`)                               | Workspace, layout, `builtinLayoutOverrides`         |
| `cherryplaylist-project`       | `useProjectStore` (`projectStore.ts`)                             | Основной плейлист-проект (главный workspace)        |
| `cherryplaylist-<workspaceId>` | `projectStoreFactory.ts` legacy / другие dynamic stores | Старые локальные записи коллекций и данные тех dynamic stores, которые ещё используют отдельный persist |

Для динамических workspace id — **один ключ на каждый** уникальный `workspaceId`, для которого создан персистентный store.

---

## 1. Аутентификация (`cherryplaylist-auth`)

Сохраняется через `partialize`:

- **`accessToken`** — токен доступа к API
- **`organizer`** — `{ id, name }` или `null`

Методы стора (`setToken`, `clearAuth` и т.д.) в хранилище **не** попадают.

---

## 2. Настройки (`cherryplaylist-settings`)

Группы данных:

- **Экспорт:** `exportPath`, `exportStrategy` (`copyWithNumberPrefix` | `aimpPlaylist`)
- **Файлы и плейлист:** `lastOpenedPlaylist`, `fileBrowserPathsByWorkspaceId` (`Record<WorkspaceId, string>`), legacy `fileBrowserPath` (зеркало path для `DEFAULT_FILEBROWSER_WORKSPACE_ID`; при rehydrate мигрируется в map — см. `migrateFileBrowserPathsOnRehydrate` в `settingsStore.ts`)
- **Отображение списка:** `trackItemSizePreset`, `hourDividerInterval`, `showHourDividers`
- **Аудио:** `playerAudioDeviceId`, `demoPlayerAudioDeviceId`, `demoPlayerFloatingPosition` (`{ x, y }` \| `null`), `demoPlayerFloatingSize` (`{ width, height }` \| `null`), `demoPlayerFloatingOpen` (`boolean`). `demoPlayerFloatingOpen` — persisted preference; runtime visibility floating-панели может переопределяться логикой layout и активной demo-сессии — см. [Demo Player — Floating: открытие / подавление](./demo-player.md#floating-открытие--подавление). Поле `playerInAppHeader` из настроек **удалено**; при наличии в старом persist игнорируется (основной плеер не хостится в шапке).
- **Окно операций библиотеки:** `libraryWorkflowFloatingPosition` (`{ x, y }` \| `null`) хранит положение, `libraryWorkflowFloatingSize` (`{ width, height }` \| `null`) — предпочтительный плавающий размер. Оба поля по умолчанию `null`; пока пользователь не изменил размер, используется 680×560 px. Отображаемый размер ограничивается доступной областью, не переписывая предпочтительное значение. Открытость и черновик не персистятся. Скрытие окна сохраняет работу только пока приложение запущено; workspace `library-workflow` закрепляет окно в layout. Подробности — [Библиотека](../workspaces/library.md#окно-импорта-и-сканирования) и [Floating Panels](./floating-panels.md).
- **Клавиши:** `keyBindings` (пользовательские привязки)
- **Стриминг / Онлайн:** `enableStreaming`, `streamingSource` (в UI — **Онлайн**, **Источник проигрывания**)

Поле **`_hasHydrated`** и сеттеры в persist **не** входят.

---

## 3. Рабочие пространства и layout (`cherryplaylist-workspaces`)

Ключ **`cherryplaylist-workspaces`** (persist version **1**) в `layoutStore.ts`. В `partialize` попадает срез `WorkspacePersistSlice`:

| Поле                         | Описание                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **`activeWorkspace`**        | `{ kind: 'builtin', preset }` \| `{ kind: 'user', id }` — **не** `scratch` (нормализуется при persist/rehydrate) |
| **`userWorkspaces`**         | Массив `{ id, name, layout, createdAt?, updatedAt? }` — сохранённые пользовательские снимки дерева               |
| **`builtinLayoutOverrides`** | `Partial<Record<LayoutPreset, Layout>>` — structural-override поверх фабрики для builtin (Variant A)             |
| **`layout`**                 | Живое дерево зон текущего workspace (корень, контейнеры, workspace-зоны, размеры)                                |

**Не** сохраняется (runtime only): **`isLayoutEditMode`**, **`openLayoutEditPickerKey`**, **`baselineLayout`**, dirty-хелперы. См. [layout-edit-mode.md](../../layout-edit-mode.md), [Layout System](./layout-system.md).

**По умолчанию** (свежая установка / пустой persist): `activeWorkspace: { kind: 'builtin', preset: DEFAULT_BUILTIN_PRESET }` (`collections-vertical`), `userWorkspaces: []`, `builtinLayoutOverrides: {}`, layout от `createCollectionsVerticalLayout()` / `createInitialLayout()` / `createLayoutByPreset(DEFAULT_BUILTIN_PRESET)`.

### Миграция с `cherryplaylist-layout`

Старый ключ **`cherryplaylist-layout`** (только `layout`) **не мигрируется** в пользовательский preset. При гидрации `onRehydrateStorage` всегда вызывает `removeLegacyLayoutPersistKey()` — ключ удаляется из IndexedDB. Если есть только legacy-данные, приложение стартует с дефолтным built-in `collections-vertical` (`DEFAULT_BUILTIN_PRESET`, как при первом запуске).

### Автосохранение и runtime API (`layoutStore`)

Изменения дерева layout **не привязаны к файлу проекта** (`.cherry`). Сохраняются на уровне приложения:

| Метод                              | Когда                                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `autoCommitWorkspaceChanges()`     | Перед switch / exit edit / «Создать с нуля…»; builtin — structure-only upsert override / no-op                                         |
| `saveCurrentWorkspace({ silent })` | Dirty **user** — обновить снимок в `userWorkspaces`                                                                                    |
| `saveCurrentWorkspaceAsUnnamed()`  | Dirty **scratch** — новая запись в **Мои** («Без имени» / «Без имени N»)                                                               |
| `clearBuiltinOverride(preset)`     | Удалить override из map; если preset **активен** — пересобрать live layout фабрикой; иначе только map. UI — **«Сбросить к исходному»** |
| `saveCurrentWorkspaceAs(name)`     | Явное имя (pill для scratch, импорт и т.д.)                                                                                            |

Оркестрация в UI: `useWorkspaceDirtyGuard.ts` (`requestActivateWorkspace`, `requestExitEditMode`, …). Модальных диалогов нет. Builtin **не** форкается в «Без имени». Исторические «Без имени» от старого auto-fork **не мигрируются**.

### Имена «Без имени»

Auto-save **scratch** использует `allocateUnnamedWorkspaceName()` (`workspacePreset.ts`):

1. Если нет workspace с именем **«Без имени»** → **«Без имени»**
2. Иначе → **«Без имени 2»**, **«Без имени 3»**, … (первый свободный номер)

`isUnnamedWorkspaceName()` распознаёт всю серию для UI (курсив, inline-rename). Имена в `userWorkspaces` хранятся как обычные строки.

### Подборки и layout

Содержимое и имена подборок хранятся в основном `cherryplaylist-project` persist по стабильному `collectionId`. Карта привязок связывает workspace зоны с подборками; имя пользовательского layout на хранение подборки не влияет. Если layout удалён, данные подборки остаются в проекте. Старые ключи по `workspaceId` мигрируются отдельно — см. [раздел 5](#5-старые-коллекции-по-workspace-cherryplaylist-workspaceid) и [Layout System](./layout-system.md).

**Electron:** после перезапуска восстанавливаются `activeWorkspace`, `userWorkspaces`, `builtinLayoutOverrides` и живое `layout` (для активного builtin layout согласуется с фабрикой + override при rehydrate/activate).

**Веб-демо** (`VITE_APP_MODE=demo`, `npm run dev:web`): при каждом старте `bootstrap.ts` вызывает `resetDemoPersistStorage()` и **удаляет** `cherryplaylist-workspaces` (включая overrides; и другие ключи AC12) **до** гидрации сторов. В рамках **одной** сессии страницы persist работает как обычно; полная перезагрузка снова очищает ключ. См. [веб-демо](../../web-demo.md), [layout-edit-mode.md](../../layout-edit-mode.md).

### Экспорт/импорт bundle

Настройки и workspace можно выгрузить в JSON (`cherryplaylist-settings-bundle.json`, `schemaVersion: 1`) из **Настройки → Резервная копия настроек**. В bundle входят поля `settingsStore`, `userWorkspaces`, **`builtinLayoutOverrides`**, опционально `activeWorkspace`. Живое дерево `layout` вне сохранённых user workspace / overrides **не** экспортируется отдельно.

**Безопасность:** в bundle **нет** данных auth (`accessToken`, `organizer`, `refreshToken`) — экспортируются только поля `settingsStore`; валидатор `validateSettingsExportBundle` отклоняет файлы с auth-полями. См. [Settings Store](../stores/settings-store.md).

---

## 4. Основной проект (`cherryplaylist-project`)

Сохраняется существенная часть состояния проекта:

- **`name`**, **`items`**, **`settings`**
- **`trackSettings`**, **`groupSettings`** — в JSON как массивы пар `[id, value]` (Map сериализуется так в `partialize`)
- **`sessionState`** — режим сессии, проигранные/отключённые треки и группы, текущий трек, время старта и т.д. (см. типы в `@core/types/project`)
- **`collections`** — массив `{ id, name, items }` всех подборок проекта
- **`collectionBindings`** — карта `workspaceId → collectionId`; несколько workspace могут ссылаться на одну подборку
- **`legacyCollectionsMigrationComplete`** — отметка о завершении однократной миграции доступных прежних коллекций
- **`meta`** (урезанно для сериализации):
  - `filePath`, `isDirty`, `lastSavedAt`
  - **`linkedParty`** — только `{ id, shortCode }` или `null` (URL в persist не хранится)
  - **`partyTrackDisplay`** — настройки отображения имён треков для страницы вечеринки (`stripLeadingCharsEnabled`, режим `count` \| `untilDelimiter`, count, delimiter; см. [Party](../workspaces/party.md#отображение-имён-треков-party-track-display))
  - **`partyThemeId`** (опционально) — черновик/кэш идентификатора темы вечеринки (до синхронизации с сервером)
  - **`partyCustomizationSettings`** (опционально) — черновик/кэш настроек кастомизации темы (локальный JSON), включая `groupDisplayDepth`

### Тема вечеринки: сервер и локальный кэш

- **Источник правды** для опубликованной вечеринки: **API/БД** — поля `partyThemeId` и `customizationSettings` возвращаются в `GET /api/parties/{partyId}` (см. корневой [CONTRACTS.md](../../../../CONTRACTS.md), секция **PartyDto**).
- После успешной загрузки метаданных с сервера CherryPlayList **приводит локальный `meta`** в соответствие с ответом (палитра и тема в UI соответствуют тому, что на сервере для последней публикации).
- Значения **`partyThemeId`** и **`partyCustomizationSettings`** в `cherryplaylist-project` и в файле **`.cherry`** — это **локальный кэш/черновик**: перенос между сессиями, работа до прихода ответа сети, сохранение в файле проекта. Они **не заменяют** серверное состояние после синхронизации; при расхождении приоритет у данных **с сервера** после успешного `getParty`.

Те же **`partyThemeId`** и **`partyCustomizationSettings`** записываются в файл проекта `.cherry` при сохранении на диск — см. [Save / Load](./save-load.md).

**Не** сохраняется в persist (на уровне `partialize` / merge):

- выбор элементов **`selectedItemIds`** — после восстановления сбрасывается.

---

## 5. Старые коллекции по workspace (`cherryplaylist-<workspaceId>`)

Новые подборки входят в `collections` основного `cherryplaylist-project` persist и не получают отдельный persist-ключ. Workspace-store адаптеры направляют операции к общей сущности проекта.

При запуске локального проекта однократная миграция ищет старые `cherryplaylist-<workspaceId>` только для collection-зон, присутствующих в текущем layout, сохранённых пользовательских layout и встроенных override. Найденные коллекции переносятся вместе с именем и элементами, а исходные ключи сохраняются. Если workspace ID больше не встречается в этих layout, старая запись остаётся нетронутой, но автоматически не восстанавливается.

Другие dynamic stores могут по-прежнему иметь отдельный persist-ключ; перед добавлением нового такого store см. его модуль и `projectStoreFactory.ts`.

---

## Поведение при старте

Восстановление из IndexedDB **асинхронно**. Код, которому нужны уже подгруженные данные (например восстановление сессии), должен учитывать **hydration** `persist` (см. использование `onFinishHydration` / `hasHydrated` в компонентах player и в `useSessionRecovery`).

В **веб-демо** перед гидрацией выполняется сброс ключей AC12 (`resetDemoPersistStorage` в `src/bootstrap.ts`) — см. [веб-демо](../../web-demo.md#что-работает-в-демо).

---

## См. также

- [Архитектура хранения](./storage-architecture.md)
- [Storage](./storage.md)
- [Layout System](./layout-system.md) — built-in vs user workspace, pill UI
- [Веб-демо](../../web-demo.md) — сброс persist (AC12) при bootstrap
- [Режим редактирования layout](../../layout-edit-mode.md) — edit mode, автосохранение workspace
- [Settings Store](../stores/settings-store.md) — экспорт/импорт bundle
- [Project Store](../stores/project-store.md)
- [Save / Load](./save-load.md) — файл проекта на диске
