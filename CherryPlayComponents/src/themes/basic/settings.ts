import type { ThemeCustomizationOption, ThemeMetadata } from '../themeMetadata';

import {
  BASE_THEME_COLOR_PALETTES,
  DEFAULT_BASIC_THEME_CUSTOMIZATION_SETTINGS,
  getBasicThemePaletteCatalog,
  normalizeBasicThemePaletteSettings,
  resolveBasicThemeCssSettings,
} from './palette';

export const getBasicCustomizationOptions = (
  settings?: Partial<Record<string, unknown>>,
): ThemeCustomizationOption[] => {
  const normalized = normalizeBasicThemePaletteSettings(settings);
  const catalogSelectOptions = getBasicThemePaletteCatalog(settings).map((palette) => ({
    value: palette.id,
    label: palette.label,
  }));
  const paletteIdOptions = catalogSelectOptions.some((option) => option.value === 'base')
    ? catalogSelectOptions
    : [{ value: 'base', label: BASE_THEME_COLOR_PALETTES.base.nameRu }, ...catalogSelectOptions];

  return [
    {
      key: 'paletteId',
      type: 'select',
      defaultValue: normalized.paletteId,
      label: 'Палитра',
      options: paletteIdOptions,
    },
    {
      key: 'customPalette.accentPrimary',
      type: 'color',
      defaultValue: normalized.customPalette.accentPrimary,
      label: 'Кастом: основной акцент',
    },
    {
      key: 'customPalette.textPrimary',
      type: 'color',
      defaultValue: normalized.customPalette.textPrimary,
      label: 'Кастом: основной текст',
    },
    {
      key: 'customPalette.backgroundPrimary',
      type: 'color',
      defaultValue: normalized.customPalette.backgroundPrimary,
      label: 'Кастом: фон',
    },
    {
      key: 'customPalette.trackAreaBackground',
      type: 'color',
      defaultValue: normalized.customPalette.trackAreaBackground,
      label: 'Кастом: фон списка',
    },
    {
      key: 'customPalette.trackBackground',
      type: 'color',
      defaultValue: normalized.customPalette.trackBackground,
      label: 'Кастом: фон трека',
    },
  ];
};

export const resolveBasicThemeSettings = (settings?: Record<string, unknown>) => {
  const values = resolveBasicThemeCssSettings(settings);
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
};

export const BASIC_THEME_SETTINGS_DEFAULTS: Record<string, unknown> =
  DEFAULT_BASIC_THEME_CUSTOMIZATION_SETTINGS;

export const BASIC_THEME_METADATA: ThemeMetadata = {
  id: 'basic',
  defaultCustomizationSettings: BASIC_THEME_SETTINGS_DEFAULTS,
  customizationOptions: getBasicCustomizationOptions(),
  resolveCustomizationOptions: getBasicCustomizationOptions,
  resolveCssSettings: resolveBasicThemeSettings,
  cssSettingKeys: Object.keys(resolveBasicThemeSettings()),
};
