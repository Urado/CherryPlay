import {
  getDefaultCustomizationSettings,
  isValidPartyTheme,
  normalizeBasicThemePaletteSettings,
  type PartyThemeId,
} from '@cherryplay/components';

export function resolveLoadedCustomizationSettings(
  resolvedThemeId: PartyThemeId,
  customizationSettings: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const defaults = getDefaultCustomizationSettings(resolvedThemeId);
  const hasMeaningful =
    customizationSettings &&
    typeof customizationSettings === 'object' &&
    !Array.isArray(customizationSettings) &&
    Object.keys(customizationSettings).length > 0;

  if (!hasMeaningful) {
    return defaults as Record<string, unknown>;
  }

  const raw = customizationSettings as Record<string, unknown>;
  if (resolvedThemeId === 'basic') {
    return normalizeBasicThemePaletteSettings({
      ...defaults,
      ...raw,
    }) as Record<string, unknown>;
  }

  return { ...defaults, ...raw } as Record<string, unknown>;
}

export function resolveThemeFromMeta(
  partyThemeId: string | undefined,
  partyCustomizationSettings: Record<string, unknown> | undefined,
): { themeId: PartyThemeId; customizationSettings: Record<string, unknown> } {
  const tid = partyThemeId;
  if (tid && isValidPartyTheme(tid)) {
    const themeId = tid as PartyThemeId;
    return {
      themeId,
      customizationSettings: resolveLoadedCustomizationSettings(
        themeId,
        partyCustomizationSettings,
      ),
    };
  }

  return {
    themeId: 'cyberpunk',
    customizationSettings: getDefaultCustomizationSettings('cyberpunk') as Record<string, unknown>,
  };
}

/** Stable key for party API fetch dedup; invalidates when link or project theme meta changes. */
export function buildPartyPreviewFetchKey(
  linkedParty: { id: string; shortCode?: string } | null | undefined,
  partyThemeId: string | undefined,
  partyCustomizationSettings: Record<string, unknown> | undefined,
): string | null {
  if (!linkedParty) {
    return null;
  }

  const customizationFingerprint =
    partyCustomizationSettings && typeof partyCustomizationSettings === 'object'
      ? JSON.stringify(partyCustomizationSettings)
      : '';

  return `${linkedParty.id}:${linkedParty.shortCode ?? ''}:${partyThemeId ?? ''}:${customizationFingerprint}`;
}
