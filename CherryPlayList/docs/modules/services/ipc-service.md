# IPC Service

Сервис для безопасной коммуникации между renderer и main процессами Electron.

## Описание

Обёртка над Electron IPC API с автоматической обработкой ошибок и показом уведомлений. Все каналы должны быть whitelisted в `electron/preload.ts`.

## Основные компоненты

- **ipcService** (`src/shared/services/ipcService.ts`) - Класс сервиса IPC

## Основной метод

`invoke<T>(channel: string, payload?: any, showNotification?: boolean): Promise<T>` — универсальный метод для вызова IPC каналов с автоматической обработкой ошибок.

## Категории каналов

- **File Browser**: `fileBrowser:listDirectory`, `fileBrowser:statFile`, `fileBrowser:findAudioFilesRecursive`
- **Audio**: `audio:getDuration`, `audio:getFileUrl`, `audio:analyzeLoudness`, `audio:statAudioFile` — см. [Загрузка файлов (Electron)](../audio/playback-layers.md#загрузка-файлов-electron), [Нормализация громкости](../audio/loudness-normalization.md)

### Audio: `audio:getFileUrl`

Возвращает playable URL для локального файла. **Содержимое файла по IPC не передаётся** — только закодированный путь.

| Поле ответа | Значение                                              |
| ----------- | ----------------------------------------------------- |
| `url`       | `cherryplay-audio:///<base64url(utf8-absolute-path)>` |

Main process:

1. `audio:getFileUrl` (`electron/ipc/audio.ts`): `validatePath`, `path.resolve`, `isAudioFile()` (проверка расширения), `stat` — path должен быть файлом.
2. При запросе URL renderer обращается к custom protocol `cherryplay-audio` (`electron/protocol/cherryplayAudio.ts`).
3. Handler декодирует путь, снова `validatePath` (внутри — `path.resolve`), `isAudioFile()`, `stat`; отдаёт поток через `net.fetch(file://…)` — без полной копии файла в renderer.

Оба шага (IPC и protocol handler) отклоняют пути с неподдерживаемым расширением и неаудио-файлы; `path.resolve` нормализует путь до абсолютного (в URL кодируется уже resolved path).

Renderer: `ipcService.getAudioFileUrl()` → `createDefaultPlatformAudioAdapter`. Канал `audio:getFileSource` **удалён**.

CSP в `electron/main.ts` разрешает `cherryplay-audio:` в `default-src` и `media-src`.

### Audio: `audio:analyzeLoudness`

Один IPC-контракт на всех платформах с `supportsLoudnessAnalysis`. Исходные аудиофайлы **не изменяются**.

| Runtime            | Реализация                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------- |
| **Electron**       | FFmpeg `ebur128=peak=true` в main (`electron/audio/loudnessScanner.ts`)                   |
| **Web demo**       | Детерминированные фикстуры (`demoLoudnessAnalyzer.ts` via `WebDemoPlatform`) — без FFmpeg |
| **Capacitor stub** | Capability `false`; канал не используется UI                                              |

**Запрос** (`ipcService.analyzeLoudness(path, targetLufs)`):

| Поле         | Тип      | Обязательно | Описание                                                             |
| ------------ | -------- | ----------- | -------------------------------------------------------------------- |
| `path`       | `string` | да          | Абсолютный путь к локальному аудиофайлу (в demo — путь из фикстур)   |
| `targetLufs` | `number` | нет         | Целевая громкость; по умолчанию `-18`; допустимый диапазон `-70`…`0` |

**Безопасность (Electron):** та же валидация, что у `audio:getDuration` — `validatePath` (anti-traversal), `path.resolve`, `isAudioFile()`, лимит размера файла (`MAX_AUDIO_FILE_BYTES`). В demo — проверка demo-audio path / наличия профиля.

**Ответ (envelope):**

| Случай                                          | Форма                                            |
| ----------------------------------------------- | ------------------------------------------------ |
| Ошибка валидации пути / невалидный `targetLufs` | `{ success: false, error: string }`              |
| Скан завершён (включая сбой FFmpeg/parse)       | `{ success: true, data: LoudnessAnalyzeResult }` |
| Неожиданное исключение handler                  | `{ success: false, error: string }`              |

`LoudnessAnalyzeResult` — discriminated union:

- **`status: 'ok'`** — `integratedLufs`, `lraLowLufs` (optional), `lraLu` (optional), `truePeakDb`, `trackGainDb` (с headroom −1 dBTP), `fileMtime`, `algorithmVersion` (`1`)
- **`status: 'error'`** — `errorMessage` (ошибка скана; IPC envelope при этом `success: true`)

Electron: скан в main serializes через внутреннюю очередь (один FFmpeg за раз). Renderer: `loudnessService.scanTrack` → `PlatformAudioAdapter` / `ipcService`. Подробнее: [Нормализация громкости](../audio/loudness-normalization.md), [веб-демо](../../web-demo.md).

### Audio: `audio:statAudioFile`

Лёгкий `stat` для проверки staleness без полного скана loudness. Electron — `fs.stat`; web demo — фикстурный `mtimeMs`/`size` из `demoLoudnessAnalyzer` / demo file tree.

**Запрос:** `{ path: string }` — та же path-валидация, что у `audio:analyzeLoudness`.

**Ответ:** `{ success: true, data: { mtimeMs: number, size: number } }` или `{ success: false, error: string }`.

Renderer: `ipcService.statAudioFile(path)`; используется `loudnessService` для сравнения `fileMtime` с `track.loudness.fileMtime`.

- **Export**: `export:execute`, `export:aimp`, `export:copyTracksToFolder`
- **Project**: `project:save`, `project:load`
- **Dialog**: `dialog:showOpenDialog`, `dialog:showSaveDialog`, `dialog:showOpenFileDialog`
- **Library**: `library:chooseCatalog`, `library:getSnapshot`, `library:importFile`, `library:createTag`, `library:createGroup`, `library:assignTagToTrack`, `library:assignTagToGroup`, `library:removeTagFromTrack`, `library:removeTagFromGroup`, `library:setBpm`, `library:setTimeSignature`, `library:setBpmFromTaps`, `library:filterByTags`, `library:commonTagIds`
- **System**: `system:getPath`

### Library

The main process selects or creates the catalog folder, persists domain snapshots through `FileLibraryRepository`, and applies mutations through `LibraryApplication` or `Library`. `library:chooseCatalog` returns `{ catalogRef, snapshot }` or `null` when cancelled. The renderer chooses audio files with `dialog:showOpenFileDialog` and passes the selected path to `library:importFile`. Snapshot and mutation calls return the standard IPC response envelope; mutations return the updated domain snapshot, except tag filtering and common-tag lookup, which return track or tag IDs.

## Обработка ошибок

Все ошибки автоматически логируются и показываются пользователю через уведомления (если `showNotification: true`).
