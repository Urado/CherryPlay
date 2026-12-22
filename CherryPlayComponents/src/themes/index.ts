import React from 'react';

import type { PartyDisplayData, PartyPlaylistData, PlaybackState, PlayerItem } from '../types';

import { ArtDecoThemeCustomizationEditor } from './art-deco/CustomizationEditor';
import {
  PartyDisplay as BasePartyDisplay,
  PlaylistView as BasePlaylistView,
  CurrentTrackDisplay as BaseCurrentTrackDisplay,
  PartyInfoDisplay as BasePartyInfoDisplay,
} from './base';
import { BasicThemeCustomizationEditor } from './basic';
import { BASIC_THEME_CUSTOMIZATION_OPTION_KEYS, resolveBasicThemePalette } from './basic/palette';
import { CyberpunkThemeCustomizationEditor } from './cyberpunk/CustomizationEditor';
import { CurrentTrackDisplay as NewYearCurrentTrackDisplay } from './new-year/CurrentTrackDisplay';
import { NewYearThemeCustomizationEditor } from './new-year/CustomizationEditor';
import { PartyDisplay as NewYearPartyDisplay } from './new-year/PartyDisplay';
import { PlaylistView as NewYearPlaylistView } from './new-year/PlaylistView';
import {
  DEFAULT_PARTY_THEME_ID,
  type PartyThemeId,
  type ThemeCustomizationEditorProps,
} from './partyThemeTypes';
import { SakuraThemeCustomizationEditor } from './sakura/CustomizationEditor';
import {
  PartyDisplay as SpringCrossStepPartyDisplay,
  PlaylistView as SpringCrossStepPlaylistView,
  CurrentTrackDisplay as SpringCrossStepCurrentTrackDisplay,
  PartyInfoDisplay as SpringCrossStepPartyInfoDisplay,
} from './spring-cross-step';
import { SpringCrossStepThemeCustomizationEditor } from './spring-cross-step/CustomizationEditor';

export interface PartyThemeComponents {
  PartyDisplay: React.ComponentType<{
    data: PartyDisplayData<PartyThemeId>;
    className?: string;
    showPlayer?: boolean;
  }>;
  PlaylistView: React.ComponentType<{
    playlist: PartyPlaylistData;
    currentTrackId?: string | null;
    playedTrackIds?: string[];
    disabledTrackIds?: string[];
    disabledGroupIds?: string[];
    groupDisplayDepth?: number;
    isSessionActive?: boolean;
    className?: string;
    themeId?: string;
  }>;
  CurrentTrackDisplay: React.ComponentType<{
    playbackState: PlaybackState | null;
    playlist: PartyPlaylistData | { items: PlayerItem[] };
    className?: string;
    themeId?: string;
  }>;
  PartyInfoDisplay: React.ComponentType<{
    data: import('./base').PartyInfoDisplayData;
    className?: string;
  }>;
  CustomizationEditor?: React.ComponentType<ThemeCustomizationEditorProps>;
}

export { DEFAULT_PARTY_THEME_ID };
export type { PartyThemeId, ThemeCustomizationEditorProps };

export interface PartyTheme {
  id: PartyThemeId;
  name: string;
  description: string;
  cssPath: string;
  qrStyle: PartyQrStyle;
  qrImage?: string;
  resolveQrStyle?: (settings?: Partial<Record<string, unknown>>) => PartyQrStyle;
  customizationOptions?: string[];
  components: PartyThemeComponents;
}

export interface PartyQrStyle {
  foreground: string;
  background: string;
  accent: string;
  frame: string;
}

export interface PartyThemeRegistry {
  [key: string]: PartyTheme;
}

export const BASE_COMPONENTS: PartyThemeComponents = {
  PartyDisplay: BasePartyDisplay,
  PlaylistView: BasePlaylistView,
  CurrentTrackDisplay: BaseCurrentTrackDisplay,
  PartyInfoDisplay: BasePartyInfoDisplay,
};

export interface CreatePartyThemeConfig {
  id: PartyThemeId;
  name: string;
  description: string;
  cssPath: string;
  qrStyle: PartyQrStyle;
  qrImage?: string;
  resolveQrStyle?: (settings?: Partial<Record<string, unknown>>) => PartyQrStyle;
  customizationOptions?: string[];
  overrides?: Partial<PartyThemeComponents>;
}

export const createPartyTheme = (config: CreatePartyThemeConfig): PartyTheme => {
  return {
    id: config.id,
    name: config.name,
    description: config.description,
    cssPath: config.cssPath,
    qrStyle: config.qrStyle,
    qrImage: config.qrImage,
    resolveQrStyle: config.resolveQrStyle,
    customizationOptions: config.customizationOptions,
    components: {
      ...BASE_COMPONENTS,
      ...config.overrides,
    },
  };
};

export const PARTY_THEME_REGISTRY: PartyThemeRegistry = {
  cyberpunk: createPartyTheme({
    id: 'cyberpunk',
    name: 'Cyberpunk',
    description: 'Футуристический стиль с неоновыми зелёными акцентами и свечением.',
    cssPath: './cyberpunk/index.css',
    qrStyle: { foreground: '#00ff00', background: '#0a0a0a', accent: '#00ff88', frame: 'neon' },
    customizationOptions: [],
    overrides: {
      CustomizationEditor: CyberpunkThemeCustomizationEditor,
    },
  }),
  sakura: createPartyTheme({
    id: 'sakura',
    name: 'Sakura',
    description: 'Пастельный стиль с мягкими розовыми оттенками.',
    cssPath: './sakura/index.css',
    qrStyle: { foreground: '#51213c', background: '#fff8fb', accent: '#df7fa5', frame: 'petal' },
    customizationOptions: [],
    overrides: {
      CustomizationEditor: SakuraThemeCustomizationEditor,
    },
  }),
  'art-deco': createPartyTheme({
    id: 'art-deco',
    name: 'Art Deco',
    description: 'Геометрический стиль ар-деко с золотистыми акцентами.',
    cssPath: './art-deco/index.css',
    qrStyle: { foreground: '#292015', background: '#fffaf0', accent: '#b58a3a', frame: 'deco' },
    customizationOptions: [],
    overrides: {
      CustomizationEditor: ArtDecoThemeCustomizationEditor,
    },
  }),
  basic: createPartyTheme({
    id: 'basic',
    name: 'Базовый',
    description: 'Лаконичный стиль с настраиваемой цветовой палитрой.',
    cssPath: './basic/index.css',
    qrStyle: { foreground: '#263143', background: '#f8fbff', accent: '#6179c8', frame: 'simple' },
    resolveQrStyle: (settings) => {
      const palette = resolveBasicThemePalette(settings).palette;
      return {
        foreground: palette.textPrimary,
        background: palette.backgroundPrimary,
        accent: palette.accentPrimary,
        frame: 'simple',
      };
    },
    customizationOptions: [...BASIC_THEME_CUSTOMIZATION_OPTION_KEYS],
    overrides: {
      CustomizationEditor: BasicThemeCustomizationEditor,
    },
  }),
  'spring-cross-step': createPartyTheme({
    id: 'spring-cross-step',
    name: 'Весенний кросс-степ',
    description:
      'Специальная тема фестиваля «Весенний кросс-степ»: светлое оформление с весенними зелёными акцентами.',
    cssPath: './spring-cross-step/index.css',
    qrStyle: { foreground: '#173b2b', background: '#f5fff6', accent: '#4a9a63', frame: 'spring' },
    qrImage: '/images/spring-cross-step-poster.jpg',
    customizationOptions: [],
    overrides: {
      PartyDisplay: SpringCrossStepPartyDisplay,
      PlaylistView: SpringCrossStepPlaylistView,
      CurrentTrackDisplay: SpringCrossStepCurrentTrackDisplay,
      PartyInfoDisplay: SpringCrossStepPartyInfoDisplay,
      CustomizationEditor: SpringCrossStepThemeCustomizationEditor,
    },
  }),
  'new-year': createPartyTheme({
    id: 'new-year',
    name: 'Новогодняя',
    description: 'Праздничная ёлка с игрушками вместо списка треков.',
    cssPath: './new-year/index.css',
    qrStyle: { foreground: '#570719', background: '#fff8e6', accent: '#e9a934', frame: 'winter' },
    customizationOptions: [],
    overrides: {
      PartyDisplay: NewYearPartyDisplay,
      PlaylistView: NewYearPlaylistView,
      CurrentTrackDisplay: NewYearCurrentTrackDisplay,
      CustomizationEditor: NewYearThemeCustomizationEditor,
    },
  }),
};

export const partyThemes: PartyTheme[] = Object.values(PARTY_THEME_REGISTRY);

export const getPartyTheme = (partyThemeId: PartyThemeId): PartyTheme | undefined => {
  return PARTY_THEME_REGISTRY[partyThemeId];
};

export const applyPartyTheme = (partyThemeId: PartyThemeId, element: HTMLElement): void => {
  element.setAttribute('data-theme', partyThemeId);
};

export const isValidPartyTheme = (partyThemeId: string): partyThemeId is PartyThemeId => {
  return partyThemeId in PARTY_THEME_REGISTRY;
};

export const getPartyThemeOrDefault = (partyThemeId: string | undefined | null): PartyTheme => {
  if (partyThemeId && isValidPartyTheme(partyThemeId)) {
    return PARTY_THEME_REGISTRY[partyThemeId];
  }
  return PARTY_THEME_REGISTRY[DEFAULT_PARTY_THEME_ID];
};

export const resolvePartyQrStyle = (
  partyThemeId: string | undefined | null,
  settings?: Partial<Record<string, unknown>>,
): PartyQrStyle => {
  const theme = getPartyThemeOrDefault(partyThemeId);
  return theme.resolveQrStyle?.(settings) ?? theme.qrStyle;
};

export const resolvePartyQrImage = (
  partyThemeId: string,
  settings?: Partial<Record<string, unknown>>,
): string | undefined => {
  const uploadedImage = settings?.qrLogoUrl;
  return typeof uploadedImage === 'string' && uploadedImage.trim()
    ? uploadedImage.trim()
    : getPartyThemeOrDefault(partyThemeId).qrImage;
};

export {
  getThemeMetadata,
  getDefaultCustomizationSettings,
  getCustomizationOption,
  type ThemeMetadata,
  type ThemeCustomizationOption,
  type CustomizationOptionType,
  type SelectOption,
  type ThemeCustomizationSettingsMap,
  type CustomizationSettings,
  type CyberpunkCustomizationSettings,
  type SakuraCustomizationSettings,
  type ArtDecoCustomizationSettings,
  type BasicCustomizationSettings,
  type BasicCustomizationOptionSettings,
  type SpringCrossStepCustomizationSettings,
  type NewYearCustomizationSettings,
} from './themeMetadata';

export {
  BASIC_THEME_CUSTOMIZATION_OPTION_KEYS,
  DEFAULT_BASIC_THEME_ACCENT,
  DEFAULT_BASIC_THEME_CUSTOM_PALETTE,
  DEFAULT_BASIC_THEME_CUSTOMIZATION_SETTINGS,
  BASIC_THEME_FAMILY_IDS,
  BASIC_THEME_DARK_GRADIENT_PRESETS,
  BASIC_THEME_LIGHT_GRADIENT_PRESETS,
  BASIC_THEME_DARK_NEON_PRESETS,
  BASIC_THEME_LIGHT_ACCENT_PRESETS,
  BASIC_THEME_MANUAL_PALETTE_LABEL,
  BASIC_THEME_USER_SAVED_CATALOG_PREFIX,
  areBasicCustomPalettesEqual,
  buildBasicFamilyCustomPalette,
  buildBasicThemePaletteCatalog,
  deriveDarkGradientFromAccent,
  deriveDarkNeonFromAccent,
  deriveLightAccentFromAccent,
  deriveLightGradientFromAccent,
  getBasicThemePaletteCatalog,
  getDefaultBasicThemeCustomPalette,
  isBasicThemeFamilyPaletteId,
  isBasicThemePaletteId,
  normalizeBasicThemePaletteSettings,
  normalizeHexColor,
  parseBasicThemeUserSavedCatalogId,
  resolveBasicThemePalette,
  resolveBasicThemeCssSettings,
  sanitizeBasicUserSavedPalettes,
} from './basic/palette';
export type {
  BaseThemeColorPaletteCatalogItem,
  BaseThemeColorPaletteId,
  BaseThemeColorPaletteSelectionId,
  BaseThemeColorPaletteSettings,
  BaseThemeColorCustomizationSettings,
  BaseThemeCustomColorPalette,
  BaseThemeFamilyPaletteId,
  BaseThemeUserSavedPalette,
  BaseThemeResolvedCssVars,
} from './basic/palette';
