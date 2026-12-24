import React, { useMemo } from 'react';

import type { PartyThemeId } from '../../themes';
import { getThemeMetadata } from '../../themes/themeMetadata';

export const usePartyThemeVars = (
  partyThemeId: PartyThemeId,
  customizationSettings?: Record<string, unknown>,
): React.CSSProperties => {
  return useMemo(() => {
    const vars: Record<string, string> = {};
    const metadata = getThemeMetadata(partyThemeId, customizationSettings);

    if (!metadata) {
      return vars;
    }

    const mergedSettings = metadata.resolveCssSettings
      ? metadata.resolveCssSettings(customizationSettings)
      : { ...metadata.defaultCustomizationSettings, ...(customizationSettings || {}) };

    const optionByKey = new Map(metadata.customizationOptions.map((o) => [o.key, o]));

    const allowedKeys =
      metadata.cssSettingKeys ?? metadata.customizationOptions.map((option) => option.key);

    for (const key of allowedKeys) {
      const value = mergedSettings[key as keyof typeof mergedSettings];
      const option = optionByKey.get(key);
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string' && typeof value !== 'number') continue;

      const transformedValue = option?.transform ? option.transform(value) : String(value);

      vars[`--${key}`] = transformedValue;
    }

    return vars;
  }, [partyThemeId, customizationSettings]);
};
