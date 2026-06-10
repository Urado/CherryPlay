# Party Display Workspace

Отдельная зона с превью вечеринки («как будет выглядеть в браузере») — компонент `PartyDisplay` из CherryPlayComponents.

## Регистрация

- **ID:** `party-display-workspace`
- **Тип:** `partyDisplay`
- **Модуль:** `index.ts` (импорт в `entry.tsx`)

## Данные

- Плейлист, playback, track display — из project/settings/aimp stores (`usePartyPreviewModel`)
- Название, тема, кастомизация — из `partyPreviewDraftStore` (синхронизируется из `PartyView`)

## Layout

Пресеты **Вечеринка** и **AIMP + Party**: справа вертикальный стек — Party (редактор) + Party Display (превью).
