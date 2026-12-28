# Документация по PartyTheme (темы вечеринок) CherryPlay

Basic, Cyberpunk, Sakura, Art Deco, Winter Cross Step и Crosstinental Waltz Airways собирают страницу в `index.tsx` своего каталога. Сборка использует общие блоки `PartyPage`, `PartyContent`, `PartyPlayer` и `PartyPlaylist`; тема может предоставить собственную шапку. Каждая тема экспортирует конфигурацию с компонентами, редактором и оформлением QR-кода. Реестр выбирает эту конфигурацию. Приложение передаёт `showPlayer` внутри `PartyDisplayData`. При отсутствии поля плеер показывается. Стили простых тем изолированы в их каталогах. Общий хук применяет преобразование настроек, предоставленное конкретной темой. Расчёт QR-цветов Basic находится в `basic/qrStyle.ts`. Spring Cross Step использует собственную реализацию страницы и регистрируется через `createPartyTheme` непосредственно в реестре.

Единая документация по системе PartyTheme для всех проектов CherryPlay.

## Содержание

- [Обзор](#обзор)
- [Архитектура](#архитектура)
- [Доступные PartyTheme](#доступные-partytheme)
- [Идентификаторы PartyTheme (PartyThemeId)](#идентификаторы-partytheme-partythemeid)
- [Настройки кастомизации](#настройки-кастомизации)
- [Использование в проектах](#использование-в-проектах)
- [API и типы данных](#api-и-типы-данных)
- [Добавление новой PartyTheme](#добавление-новой-partytheme)

## Обзор

CherryPlay использует PartyTheme, где простые темы самостоятельно собирают страницу из общих блоков. Каждая тема владеет своей композицией и может выбирать, как соединить готовые блоки.

**Основные принципы:**

- Basic, Cyberpunk, Sakura и Art Deco собираются в собственных `themes/<id>/index.tsx`
- Общие блоки расположены в `themes/sharedThemeComponents/`, например `PartyHeader`, `PartyPlayer` и `PartyPlaylist`
- Настройки, их редактор, вычисление цветов и стили принадлежат конкретной теме
- Общие утилиты и блоки можно использовать повторно
- Все PartyTheme получают `PartyDisplayData`; `showPlayer` задаётся приложением в этих данных
- Spring Cross Step остаётся отдельной глубокой реализацией

## Архитектура

```
themes/
├── index.ts           # Реестр PartyTheme
├── partyThemeTypes.ts # PartyThemeId и общие типы
├── index.css          # Импорты CSS тем
├── sharedThemeComponents/ # Общие готовые блоки и логика отображения
│   ├── PartyPage.tsx
│   ├── PartyHeader.tsx
│   ├── PartyContent.tsx
│   ├── PartyPlayer.tsx
│   ├── PartyPlaylist.tsx
│   ├── PlaylistView.tsx
│   ├── PlaylistItem.tsx
│   └── CurrentTrackDisplay.tsx
├── cyberpunk/         # Сборка, настройки и стили темы
│   ├── index.tsx
│   ├── layout.css
│   ├── index.css
│   ├── playlist.css
│   ├── playlist-item.css
│   ├── player.css
│   └── CustomizationEditor.tsx
├── sakura/            # Сборка, настройки и стили темы
│   ├── *.css
│   └── CustomizationEditor.tsx
├── basic/             # Сборка, настройки и стили темы
│   ├── index.tsx
│   ├── settings.ts
│   ├── layout.css
│   ├── palette/       # Логика палитры basic (см. ниже)
│   ├── *.css
│   └── CustomizationEditor.tsx
└── art-deco/          # Сборка, настройки и стили темы
    ├── index.tsx
    └── layout.css
    ├── *.css
    └── CustomizationEditor.tsx
```

### Модуль палитры темы `basic` (`themes/basic/palette/`)

Исходники палитры сгруппированы в одной папке; публичный API — `palette/index.ts` (реэкспорт функций, констант и типов).

| Файл                          | Назначение                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                    | Публичный API: `getBasicThemePaletteCatalog`, `resolveBasicThemePalette`, `resolveBasicThemeCssSettings`, константы, типы |
| `paletteTypes.ts`             | Типы настроек и палитр                                                                                                    |
| `paletteConstants.ts`         | Константы и пресеты                                                                                                       |
| `paletteUtils.ts`             | Утилиты для цветов                                                                                                        |
| `familyPalettes.ts`           | Семейные палитры и производные от акцента                                                                                 |
| `paletteCatalog.ts`           | Построение каталога плиток для редактора                                                                                  |
| `normalizePaletteSettings.ts` | Нормализация входных настроек, дефолты, санитизация сохранённых палитр                                                    |

Публичные хелперы: `isBasicThemePaletteId`, `normalizeHexColor`, `getDefaultBasicThemeCustomPalette` (см. реэкспорт в `themes/index.ts`).

**Импорты в коде пакета:** предпочтительно `.../themes/basic/palette` или через barrel `themes/index.ts` / `themes/basic/index.tsx`. Файл `themes/sharedThemeComponents/colors.ts` реэкспортирует палитру Basic для общих компонентов.

**Каталог плиток в редакторе и `paletteId`**

| Контекст                                               | Поведение                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Сетка каталога в UI                                    | Плитки строятся из каталога (`getBasicThemePaletteCatalog`); отдельной плитки «Базовый» для `base` нет         |
| Хранение и резолв                                      | `paletteId: 'base'` — валидный дефолт и безопасный fallback при битых/отсутствующих настройках                 |
| Метаданные темы, селект «Палитра» (`themeMetadata.ts`) | Опция `base` при необходимости добавляется первой в список, чтобы `defaultValue` совпадал с доступными опциями |

### Как это работает

1. В `themes/<id>/index.tsx` тема явно собирает свою страницу из общих блоков
2. Реестр выбирает компонент сборки по `themeId`
3. Общая геометрия страницы определена в `themes/<id>/layout.css` и ограничена селектором темы
4. Настройки и преобразование их значений принадлежат конкретной теме
5. `groupDisplayDepth` — локальная настройка проекта с default 3; применяется к плейлисту перед публикацией

## Доступные PartyTheme

### 1. Cyberpunk (`cyberpunk`)

PartyTheme в стиле киберпанк: неоновые акценты и эффекты свечения.

- Цветовая схема: неон, темный фон
- Шрифты: моноширинные, футуристические
- Эффекты: свечение, анимации, неоновые границы

### 2. Sakura (`sakura`)

PartyTheme с пастельными розовыми оттенками.

- Цветовая схема: пастельные тона, розовый/белый
- Шрифты: элегантные, с засечками
- Эффекты: плавные переходы, цветочные элементы

### 3. Art Deco (`art-deco`)

PartyTheme в стиле ар-деко: золотые акценты и геометрические паттерны.

- Цветовая схема: золотой, черный, белый
- Шрифты: геометрические, стилизованные
- Эффекты: геометрические паттерны, градиенты

### 4. Базовый (`basic`)

PartyTheme: простой стиль в духе приложения CherryPlayList, с настраиваемой палитрой.

- Базовая палитра теперь полностью setting-driven: CSS vars вычисляются из `customizationSettings`, а не из жёстко выбранного CSS-варианта
- Цветовая схема: выбираемая палитра (`darkGradient` / `lightGradient` / `darkNeon` / `lightAccent` + `custom` + сохранённые пользователем)
- Шрифты: системные, стандартные
- Эффекты: минимальные, простые переходы
- Кастомизация: выбор палитры и 5 кастомных цветов (акцент, основной текст, фон страницы, фон списка, фон трека)
- Палитра по умолчанию и fallback: `base` (подробнее — подраздел «Модуль палитры темы `basic`» в разделе «Архитектура» выше)
- В сетке каталога: без плитки `base`; порядок плиток — по логике `paletteCatalog` (family-палитры, сохранённые пользователем, `custom`)
- При выборе предустановленной палитры её 5 цветов автоматически сохраняются в `customPalette`; при последующем переключении на `custom` пользователь видит цвета последней выбранной палитры

### 5. Весенний кросс-степ (`spring-cross-step`)

PartyTheme: светлая весенняя палитра, зелёные акценты.

- Цветовая схема: светлый зелёный фон (#f0f7e8), тёмно-зелёный текст и акценты (#1a5c2e, #7cb342)
- Шрифты: системные
- Эффекты: пульсирующий индикатор сессии, градиент прогресса с «капелькой», опциональные анимации лепестков/листьев

**CurrentTrackDisplay (переопределён в PartyTheme):** блок «Сейчас играет» дополнен опциональными строками «Предыдущий» (сверху) и «Следующий» (снизу). Порядок треков — плоский плейлист (только треки, в порядке отображения; группы не показываются). Предыдущий/следующий отображаются только если они существуют и в плейлисте больше одного трека. Строки выровнены по правому краю, без разделительных линий и отступов между ними и текущим блоком. Длительность выводится в одной строке с названием; при раскрытии названия длительность остаётся по центру по вертикали. Строки оформлены менее заметно (меньший размер, большая прозрачность); визуальный фокус остаётся на текущем треке. Только информация, без интерактивности (клики не предусмотрены). Для вычисления плоского списка треков PartyTheme использует утилиту `getFlatTracksInDisplayOrder` из `CherryPlayComponents/src/core/utils/playlist.ts`.

**PlaylistView (в PartyTheme):** строка статуса — только количество оставшихся (ещё не сыгранных) треков: «Осталось треков:» и жирное число; если осталось 0 или 1 трек — «Последний трек»; если сессия завершена и оставшихся 0 — «Вечеринка окончена» (передаётся `isSessionActive` из PartyDisplayData). Нумерация треков в списке не учитывает отменённые; у групп номер в кружке не показывается. На узких экранах (≤480px) блок статуса выравнивается по центру.

### 6. Юбилейный зимний фестиваль кросс-степа (`winter-cross-step`)

Тема фестиваля с тёмно-фиолетовой палитрой, диагональными пурпурными и коралловыми акцентами. Фон страницы затемнён поверх фиксированного изображения, а плейлист и плеер остаются на контрастных скруглённых карточках. В шапке фиксированные изображения эмблемы и надписи заменяют видимое название вечеринки; переданный `partyName` остаётся заголовком `h1` для скринридеров. Подзаголовок берётся из `PartyDisplayData.subtitle` и показывается отдельной строкой.

Тема использует `/images/winter-cross-step-background.png`, `/images/winter-cross-step-emblem.png` и `/images/winter-cross-step-title.png`. Файлы входят в сборки CherryPlayWeb и CherryPlayList. Эмблема также используется в QR-коде. Если изображение QR не загрузилось или не прошло обработку, QR-компонент повторно рендерит код без логотипа.

### 7. Crosstinental Waltz Airways (`crosstinental-waltz-airways`)

Лаконичная адаптация Art Deco для тематической вечеринки: основной цвет `#845fa1`, белые текст и акценты, золотые рамки `#e5ca93`. В шапке фиксированный широкий логотип `/images/crosstinental-waltz-airways-logo.png` заменяет видимое название; переданный `partyName` остаётся заголовком `h1` для скринридеров. Подзаголовок из `PartyDisplayData.subtitle` показывается отдельной строкой. В QR-коде используется отдельное квадратное изображение глобуса `/images/crosstinental-waltz-airways-globe.png`. Оба изображения входят в сборки CherryPlayWeb и CherryPlayList. Общая геометрия и оформление плейлиста основаны на Art Deco.

Обе темы приватные и входят в пакет с кодом `winter-cross-step`. Пакет не выдаётся автоматически; администратор может предоставить его организатору через существующую систему entitlement. Без доступа обе темы скрыты из каталога.

## Идентификаторы PartyTheme (PartyThemeId)

### TypeScript/JavaScript

Тип `PartyThemeId` и константа продукта `DEFAULT_PARTY_THEME_ID` (`'basic'`) определены в `CherryPlayComponents/src/themes/partyThemeTypes.ts` и реэкспортируются из `@cherryplay/components`. Fallback’ы в клиентах (`getPartyThemeOrDefault`, начальное состояние редактора/веба) должны использовать `DEFAULT_PARTY_THEME_ID`, а не литерал `'basic'`.

```typescript
type PartyThemeId =
  | "cyberpunk"
  | "sakura"
  | "art-deco"
  | "basic"
  | "spring-cross-step"
  | "winter-cross-step"
  | "crosstinental-waltz-airways";

const DEFAULT_PARTY_THEME_ID: PartyThemeId = "basic";
```

### C# (CherryPlayServer)

Enum `PartyThemeId` определён в `CherryPlayServer/Core/Enums/PartyThemeId.cs`:

- `Cyberpunk`, `Sakura`, `ArtDeco`, `Basic`, `SpringCrossStep`, `WinterCrossStep`, `CrosstinentalWaltzAirways`
- Автоматическая JSON сериализация в строки

Продуктовый дефолт сервера — `PartyThemeDefaults.Id` (`PartyThemeId.Basic` / `"basic"`) в `CherryPlayServer/Core/Enums/PartyThemeDefaults.cs`. Это зеркало клиентского `DEFAULT_PARTY_THEME_ID` из `@cherryplay/components`. Используется в инициализаторах `Party` / `CreatePartyDto`, в `ParsePartyThemeIdOrDefault` и как смысловой fallback неизвестных значений в `ToStringValue` (строка `"basic"` при текущем `Id = Basic`).

## Настройки кастомизации

Каждая PartyTheme может поддерживать уникальные настройки кастомизации через `customizationSettings`.

### Cyberpunk

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`).

### Sakura

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`).

### Art Deco

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`).

### Базовый (`basic`)

Поддерживается палитра базовой темы. Канонический контракт для сохранения/передачи настроек:

| Параметр        | Тип    | По умолчанию | Описание                                                                                                                                                                                           |
| --------------- | ------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paletteId`     | string | `base`       | Идентификатор палитры (`base`, `darkGradient`, `lightGradient`, `darkNeon`, `lightAccent`) или `custom`. `base` остаётся валидным fallback id, но как отдельная плитка в каталоге не отображается. |
| `customPalette` | object | base palette | Канонический объект из 5 hex-цветов: `accentPrimary`, `textPrimary`, `backgroundPrimary`, `trackAreaBackground`, `trackBackground`.                                                                |

Канонический формат хранения для `basic`:

```typescript
{
  paletteId: "base" | ... | "custom",
  customPalette: {
    accentPrimary: "#rrggbb",
    textPrimary: "#rrggbb",
    backgroundPrimary: "#rrggbb",
    trackAreaBackground: "#rrggbb",
    trackBackground: "#rrggbb"
  }
}
```

Если входные настройки невалидны или не парсятся, применяется безопасный fallback: `paletteId: "base"` и дефолтный `customPalette` для `base`.

### Весенний кросс-степ (`spring-cross-step`)

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`).

### Юбилейный зимний фестиваль кросс-степа (`winter-cross-step`)

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`). Для фона, эмблемы и фиксированной надписи используются `/images/winter-cross-step-background.png`, `/images/winter-cross-step-emblem.png` и `/images/winter-cross-step-title.png`. Эмблема используется в шапке и QR-коде; изображения надписи и эмблемы скрыты от скринридеров, а доступный `h1` получает название вечеринки. Динамический подзаголовок показывается отдельно.

### Crosstinental Waltz Airways (`crosstinental-waltz-airways`)

PartyTheme не поддерживает настройки кастомизации (редактор темы возвращает `null`). Фиксированный широкий логотип `/images/crosstinental-waltz-airways-logo.png` используется в шапке; для QR-кода используется отдельное квадратное изображение глобуса `/images/crosstinental-waltz-airways-globe.png`. Доступный `h1` получает название вечеринки, а динамический подзаголовок показывается отдельно. Лаконичное оформление основано на Art Deco: основной цвет `#845fa1`, белые текст и акценты, золотые рамки `#e5ca93`.

## Использование в проектах

PartyTheme — **изолированный** визуальный слой контента вечеринки. Контракт shell-примитивов (`Button`, `cp-button`, импорт `primitives.css`) относится к оболочке приложения (кабинет, модалки, редактор) и **не обязан** распространяться на темы: каждая PartyTheme живёт в своём `data-theme` и своих CSS. Дефолтные кнопки оболочки описаны в [CherryPlayComponents/README.md](CherryPlayComponents/README.md#default-shell-buttons).

### CherryPlayComponents (React/TypeScript)

```typescript
import { PartyDisplay } from '@cherryplay/components';
import '@cherryplay/components/themes/index.css';
import '@cherryplay/components/styles/shell-palette.css'; // Палитра оболочки

<PartyDisplay data={partyDisplayData} />
```

### CherryPlayWeb и CherryPlayList

Используйте компонент `PartyDisplay` из библиотеки. Импортируйте CSS:

```typescript
import "@cherryplay/components/themes/index.css";
```

## Доступ к темам и монетизация

Текущая модель доступа описана в [FEATURE_THEME_MONETIZATION.md](./FEATURE_THEME_MONETIZATION.md).

- Серверный источник правды: таблицы `themes`, `theme_packages`, `theme_package_items`, `organizer_entitlements`.
- Доступ к теме проверяется через пакеты:
  - auto-granted пакеты (`isAutoGranted=true`, например `free`) дают доступ всем;
  - остальные пакеты требуют активный entitlement у организатора.
- `visibility=public` + нет доступа -> тема возвращается в `visibleLockedThemes` и показывается в UI с замком/CTA.
- `visibility=private` + нет доступа -> тема скрывается из UI полностью.
- Winter Cross Step и Crosstinental Waltz Airways доступны через общий приватный пакет `winter-cross-step`.
- Если `isVisible=false`, тема запрещена для использования (`theme_not_visible`) и не возвращается в summary.

## API и типы данных

### PartyThemeComponents

`PartyDisplay` отображает страницу с плейлистом, `QrDisplay` — содержимое QR-страницы, а `PartyInfoDisplay` — сведения о вечеринке. Последняя доступна на маршруте `/party/:shortCode/info`, только когда сервер включает `Features:PartyInfoPageEnabled`; по умолчанию флаг выключен. `CustomizationEditor` используется в панели дизайна CherryPlayList.

```typescript
interface PartyThemeComponents {
  PartyDisplay: React.ComponentType<{ data: PartyDisplayData; ... }>;
  QrDisplay: React.ComponentType<PartyQrDisplayProps>;
  PartyInfoDisplay: React.ComponentType<{ data: PartyInfoDisplayData; ... }>;
  CustomizationEditor?: React.ComponentType<ThemeCustomizationEditorProps>;
}

interface ThemeCustomizationEditorProps {
  customizationSettings: Record<string, unknown>;
  onCustomizationSettingsChange: (settings: Record<string, unknown>) => void;
}
```

Тип `PartyThemeId` и интерфейс `ThemeCustomizationEditorProps` объявлены в `themes/partyThemeTypes.ts` и реэкспортируются из `themes/index.ts`, чтобы редакторы тем не тянули barrel `index.ts` только ради типов (избегаем лишних циклов зависимостей).

Для `basic` доступны настройки палитры. Cyberpunk, Sakura, Art Deco, Spring Cross Step, Winter Cross Step и Crosstinental Waltz Airways не поддерживают настройки кастомизации.

### Метаданные опций (`themeMetadata.ts`)

- **`getThemeMetadata('basic', customizationSettings?)`** — для basic возвращает актуальные `defaultValue` и списки опций (палитра, user-saved).
- **`getCustomizationOption(themeId, optionKey, customizationSettings?)`** — для `basic` передавайте текущие `customizationSettings` третьим аргументом, если нужны актуальные `defaultValue`/опции как у `getThemeMetadata`; без него для `basic` возможен устаревший снимок из `THEME_METADATA`.

### createPartyTheme

```typescript
function createPartyTheme(config: CreatePartyThemeConfig): PartyTheme;

interface CreatePartyThemeConfig {
  id: PartyThemeId;
  name: string;
  description: string;
  cssPath: string;
  customizationOptions?: string[];
  overrides?: Partial<PartyThemeComponents>;
}
```

## Добавление новой PartyTheme

### Краткая сводка

Для добавления новой PartyTheme нужно:

1. Создать CSS-файлы в `CherryPlayComponents/src/themes/<theme-id>/`
2. Экспортировать конфигурацию темы из её `index.tsx`, зарегистрировать её в `PARTY_THEME_REGISTRY` и добавить `PartyThemeId` в `partyThemeTypes.ts`.
3. Добавить значение в C# enum `CherryPlayServer/Core/Enums/PartyThemeId.cs`
4. Обновить документацию

**Важно**: Регистрация в библиотеке делает тему технически известной клиентам после обновления их сборок. Доступность организатору дополнительно определяется серверным каталогом, активными пакетами и entitlement; см. [ADDING_THEME.md](./ADDING_THEME.md).

Подробная пошаговая инструкция по добавлению новой PartyTheme находится в отдельном файле:

📖 **[ADDING_THEME.md](./ADDING_THEME.md)** - полная инструкция без примеров кода

## CSS переменные

Каждая PartyTheme задаёт CSS-переменные в селекторе `[data-theme="<theme-id>"]`. Используется стандартный набор переменных для консистентности:

- **Фон**: `--bg-primary`, `--bg-secondary`, `--bg-tertiary`, `--bg-hover`
- **Текст**: `--text-primary`, `--text-secondary`, `--text-tertiary`
- **Акценты**: `--accent-primary`, `--accent-primary-light`
- **Границы и выделение**: `--border-color`, `--selected-bg`, `--selected-border`

Настройки кастомизации преобразуются в CSS-переменные через хук `usePartyThemeVars`. Поле `cssPath` в объекте темы само не подключает CSS: импорты задаются в `themes/index.css`.

Примеры — в существующих PartyTheme в `CherryPlayComponents/src/themes/`.

## Полезные ссылки

- [CherryPlayComponents README](./CherryPlayComponents/README.md)

## QA и регрессия: базовая палитра

Чеклист для проверки feature `theme-palette-settings` (basic theme):

1. **Выбор предустановленной палитры**
   - В панели дизайна превью выбрать тему `basic`.
   - Убедиться, что отображается сетка палитр с превью.
   - Переключить 3-4 разные палитры и проверить мгновенное применение в превью.
2. **Режим `custom`**
   - Выбрать любую предустановленную палитру, затем переключиться на `Кастомная`.
   - Убедиться, что в `custom` подставились цвета последней выбранной предустановленной палитры.
   - Убедиться, что показаны ровно 5 строк редактирования цвета.
3. **Color picker + HEX**
   - Для каждой из 5 строк изменить цвет через `type="color"` и проверить применение.
   - Для каждой строки ввести валидный hex (`#112233`, `abc`) и проверить нормализацию в `#rrggbb`.
4. **Невалидный HEX и fallback**
   - Ввести невалидное значение (`#12`, `zzz`) и снять фокус.
   - Убедиться, что значение откатывается к последнему валидному цвету и UI не ломается.
5. **Персист и ре-гидрация**
   - Сохранить/опубликовать изменения, перезапустить приложение (или переоткрыть проект).
   - Проверить, что выбранный `paletteId` и кастомные цвета восстановлены.
6. **Невалидные настройки и fallback**
   - Передать невалидный `paletteId`/`customPalette` в `customizationSettings`.
   - Убедиться, что применяется безопасный дефолт (`paletteId: "base"` + base `customPalette`).
7. **Регрессия базового рендера**
   - Удалить/повредить часть `customizationSettings` для `basic`.
   - Убедиться, что применяется безопасный дефолт (`base`), без падений рендера.
8. **Границы scope UI**
   - Для `basic` убедиться, что в блоке настройки темы отображаются только палитра и 5 кастомных цветов (без лишних контролов).
