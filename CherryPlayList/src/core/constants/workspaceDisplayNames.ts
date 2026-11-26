const WORKSPACE_DISPLAY_NAMES_RU: Readonly<Record<string, string>> = {
  playlist: 'Плейлист',
  collection: 'Подборка',
  fileBrowser: 'Файлы',
  player: 'Проигрывание',
  library: 'Библиотека',
  'library-track-group': 'Группа треков',
  'library-workflow': 'Импорт и сканирование медиатеки',
  'demo-player': 'Предпрослушивание (только у вас)',
  aimp: 'AIMP',
  'party-editor': 'Настройка вечеринки',
  'party-preview': 'Как видят гости',
  drafts: 'Черновики',
  database: 'База данных',
  rules: 'Правила',
  autogenerator: 'Автогенератор',
};

export const getWorkspaceDisplayNameRu = (type: string, fallbackName?: string): string => {
  const knownName = WORKSPACE_DISPLAY_NAMES_RU[type];
  if (knownName) {
    return knownName;
  }

  const testZoneMatch = /^test(\d)$/.exec(type);
  if (testZoneMatch) {
    return `Тестовая зона ${testZoneMatch[1]}`;
  }

  return fallbackName ?? type;
};
