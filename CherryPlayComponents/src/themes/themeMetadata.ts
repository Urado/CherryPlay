import { ART_DECO_THEME_METADATA } from './art-deco/settings';
import type { BaseThemeColorCustomizationSettings } from './basic/palette';
import { BASIC_THEME_METADATA } from './basic/settings';
import { CROSSTINENTAL_WALTZ_AIRWAYS_THEME_METADATA } from './crosstinental-waltz-airways/settings';
import { CYBERPUNK_THEME_METADATA } from './cyberpunk/settings';
import type { PartyThemeId } from './partyThemeTypes';
import { SAKURA_THEME_METADATA } from './sakura/settings';
import { WINTER_CROSS_STEP_THEME_METADATA } from './winter-cross-step/settings';

export type CustomizationOptionType = 'color' | 'number' | 'text' | 'select';

export interface SelectOption {
  value: string;
  label: string;
}

export interface ThemeCustomizationOption {
  key: string;
  type: CustomizationOptionType;
  defaultValue: string | number;
  label: string;
  description?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: SelectOption[];
  transform?: (value: string | number) => string;
}

export interface ThemeMetadata {
  id: PartyThemeId;
  defaultCustomizationSettings: Record<string, unknown>;
  customizationOptions: ThemeCustomizationOption[];
  resolveCustomizationOptions?: (settings?: Record<string, unknown>) => ThemeCustomizationOption[];
  resolveCssSettings?: (settings?: Record<string, unknown>) => Record<string, string>;
  cssSettingKeys?: string[];
}

export type CyberpunkCustomizationSettings = Record<string, never>;

export type SakuraCustomizationSettings = Record<string, never>;

export type ArtDecoCustomizationSettings = Record<string, never>;

export type BasicCustomizationSettings = BaseThemeColorCustomizationSettings;

export type BasicCustomizationOptionSettings = BaseThemeColorCustomizationSettings;

export type SpringCrossStepCustomizationSettings = Record<string, never>;

export type WinterCrossStepCustomizationSettings = Record<string, never>;

export type CrosstinentalWaltzAirwaysCustomizationSettings = Record<string, never>;

export type ThemeCustomizationSettingsMap = {
  cyberpunk: CyberpunkCustomizationSettings;
  sakura: SakuraCustomizationSettings;
  'art-deco': ArtDecoCustomizationSettings;
  basic: BasicCustomizationSettings;
  'spring-cross-step': SpringCrossStepCustomizationSettings;
  'winter-cross-step-10': WinterCrossStepCustomizationSettings;
  'crosstinental-waltz-airways': CrosstinentalWaltzAirwaysCustomizationSettings;
};

export type CustomizationSettings<T extends PartyThemeId = PartyThemeId> =
  ThemeCustomizationSettingsMap[T];

export const THEME_METADATA: Record<PartyThemeId, ThemeMetadata> = {
  cyberpunk: CYBERPUNK_THEME_METADATA,
  sakura: SAKURA_THEME_METADATA,
  'art-deco': ART_DECO_THEME_METADATA,
  basic: BASIC_THEME_METADATA,
  'spring-cross-step': {
    id: 'spring-cross-step',
    defaultCustomizationSettings: {},
    customizationOptions: [],
  },
  'winter-cross-step-10': WINTER_CROSS_STEP_THEME_METADATA,
  'crosstinental-waltz-airways': CROSSTINENTAL_WALTZ_AIRWAYS_THEME_METADATA,
};

export const getThemeMetadata = (
  partyThemeId: PartyThemeId,
  customizationSettings?: Partial<Record<string, unknown>>,
): ThemeMetadata => {
  const metadata = THEME_METADATA[partyThemeId];

  if (!metadata.resolveCustomizationOptions) {
    return metadata;
  }

  return {
    ...metadata,
    customizationOptions: metadata.resolveCustomizationOptions(customizationSettings),
  };
};

export const getDefaultCustomizationSettings = <T extends PartyThemeId>(
  partyThemeId: T,
): ThemeCustomizationSettingsMap[T] => {
  const metadata = THEME_METADATA[partyThemeId];
  return metadata.defaultCustomizationSettings as ThemeCustomizationSettingsMap[T];
};

export const getCustomizationOption = (
  partyThemeId: PartyThemeId,
  optionKey: string,
  customizationSettings?: Partial<Record<string, unknown>>,
): ThemeCustomizationOption | undefined => {
  const metadata = getThemeMetadata(partyThemeId, customizationSettings);
  return metadata.customizationOptions.find((opt) => opt.key === optionKey);
};
