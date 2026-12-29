import React from 'react';

import { createQrDisplay } from '../components/PartyQrCode/createQrDisplay';
import type { PartyDisplayData, PlayerItem } from '../types';

import { ArtDecoTheme } from './art-deco';
import { BasicTheme } from './basic';
import { CrosstinentalWaltzAirwaysTheme } from './crosstinental-waltz-airways';
import { CyberpunkTheme } from './cyberpunk';
import {
  DEFAULT_PARTY_THEME_ID,
  type PartyThemeId,
  type ThemeCustomizationEditorProps,
} from './partyThemeTypes';
import { SakuraTheme } from './sakura';
import {
  PartyDisplay as BasePartyDisplay,
  PartyInfoDisplay as BasePartyInfoDisplay,
} from './sharedThemeComponents';
import { PartyInfoDisplay as SpringCrossStepPartyInfoDisplay } from './spring-cross-step';
import { SpringCrossStepThemeCustomizationEditor } from './spring-cross-step/CustomizationEditor';
import { SpringQrDisplay } from './spring-cross-step/QrDisplay';
import { SpringPartyDisplay } from './spring-cross-step/SpringPartyDisplay';
import { WinterCrossStepTheme } from './winter-cross-step';

export interface PartyThemeComponents {
  QrDisplay: React.ComponentType<PartyQrDisplayProps>;
  PartyDisplay: React.ComponentType<{
    data: PartyDisplayData<PartyThemeId>;
    renderTrackAccessory?: (item: PlayerItem, isCancelled: boolean) => React.ReactNode;
    renderPlaylistEnd?: React.ReactNode;
  }>;
  DanceBookNoteView?: React.ComponentType<DanceBookNoteViewProps>;
  PartyInfoDisplay: React.ComponentType<{
    data: import('./sharedThemeComponents').PartyInfoDisplayData;
    className?: string;
  }>;
  CustomizationEditor?: React.ComponentType<ThemeCustomizationEditorProps>;
}

export interface DanceBookNoteViewProps {
  itemId: string;
  itemName: string;
  isCancelled: boolean;
  hasNote: boolean;
  isOpen: boolean;
  draft: string;
  saveFailed: boolean;
  maxLength: number;
  disabled: boolean;
  anchorName: string;
  triggerRef: React.RefObject<HTMLButtonElement>;
  popoverRef: React.RefObject<HTMLDivElement>;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  onToggle: () => void;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

export interface PartyQrDisplayProps {
  value: string;
  title: string;
  settings?: Record<string, unknown>;
}

export { DEFAULT_PARTY_THEME_ID };
export type { PartyThemeId, ThemeCustomizationEditorProps };

export interface PartyTheme {
  id: PartyThemeId;
  name: string;
  description: string;
  cssPath: string;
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
  QrDisplay: createQrDisplay(() => ({
    foreground: '#263143',
    background: '#f8fbff',
    accent: '#6179c8',
    frame: 'simple',
  })),
  PartyDisplay: BasePartyDisplay,
  PartyInfoDisplay: BasePartyInfoDisplay,
};

export interface CreatePartyThemeConfig {
  id: PartyThemeId;
  name: string;
  description: string;
  cssPath: string;
  customizationOptions?: string[];
  overrides?: Partial<PartyThemeComponents>;
}

export const createPartyTheme = (config: CreatePartyThemeConfig): PartyTheme => {
  return {
    id: config.id,
    name: config.name,
    description: config.description,
    cssPath: config.cssPath,
    customizationOptions: config.customizationOptions,
    components: {
      ...BASE_COMPONENTS,
      ...config.overrides,
    },
  };
};

export const PARTY_THEME_REGISTRY: PartyThemeRegistry = {
  cyberpunk: CyberpunkTheme,
  sakura: SakuraTheme,
  'art-deco': ArtDecoTheme,
  basic: BasicTheme,
  'spring-cross-step': createPartyTheme({
    id: 'spring-cross-step',
    name: 'Весенний кросс-степ',
    description:
      'Специальная тема фестиваля «Весенний кросс-степ»: светлое оформление с весенними зелёными акцентами.',
    cssPath: './spring-cross-step/index.css',
    customizationOptions: [],
    overrides: {
      QrDisplay: SpringQrDisplay,
      PartyDisplay: SpringPartyDisplay,
      PartyInfoDisplay: SpringCrossStepPartyInfoDisplay,
      CustomizationEditor: SpringCrossStepThemeCustomizationEditor,
    },
  }),
  'winter-cross-step-10': WinterCrossStepTheme,
  'crosstinental-waltz-airways': CrosstinentalWaltzAirwaysTheme,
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
  type WinterCrossStepCustomizationSettings,
  type CrosstinentalWaltzAirwaysCustomizationSettings,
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
