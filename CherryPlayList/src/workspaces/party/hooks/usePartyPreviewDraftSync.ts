import { isValidPartyTheme, type PartyThemeId } from '@cherryplay/components';
import { useEffect, useRef } from 'react';

import { partyService } from '@shared/services/partyService';
import { useAuthStore, usePartyPreviewDraftStore, useProjectStore } from '@shared/stores';

import {
  buildPartyPreviewFetchKey,
  resolveLoadedCustomizationSettings,
  resolveThemeFromMeta,
} from '../utils/partyPreviewDraftUtils';

/**
 * Hydrates {@link usePartyPreviewDraftStore} from project meta and linked party API
 * so party display zones work without mounting {@link PartyView}.
 */
export function usePartyPreviewDraftSync(): void {
  const isAuth = useAuthStore((state) => state.isAuthenticated());
  const partyThemeId = useProjectStore((state) => state.meta.partyThemeId);
  const partyCustomizationSettings = useProjectStore(
    (state) => state.meta.partyCustomizationSettings,
  );
  const linkedParty = useProjectStore((state) => state.meta.linkedParty);
  const projectName = useProjectStore((state) => state.name);
  const lastPartyFetchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const { themeId, customizationSettings } = resolveThemeFromMeta(
      partyThemeId,
      partyCustomizationSettings,
    );
    usePartyPreviewDraftStore.getState().setDraft({
      themeId,
      customizationSettings,
    });
  }, [partyThemeId, partyCustomizationSettings]);

  useEffect(() => {
    if (!linkedParty || !isAuth) {
      lastPartyFetchKeyRef.current = null;
      if (!linkedParty) {
        usePartyPreviewDraftStore.getState().setDraft({
          partyName: projectName || '',
          partyTitle: '',
          partySubtitle: '',
        });
      }
      return;
    }

    const partyFetchKey = buildPartyPreviewFetchKey(
      linkedParty,
      partyThemeId,
      partyCustomizationSettings,
    );
    if (partyFetchKey !== null && lastPartyFetchKeyRef.current === partyFetchKey) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const party = await partyService.getParty(linkedParty.id);
        if (cancelled) {
          return;
        }

        if (partyFetchKey !== null) {
          lastPartyFetchKeyRef.current = partyFetchKey;
        }
        const resolvedThemeId: PartyThemeId =
          party.partyThemeId && isValidPartyTheme(party.partyThemeId)
            ? party.partyThemeId
            : 'cyberpunk';

        usePartyPreviewDraftStore.getState().setDraft({
          partyName: party.name ?? '',
          partyTitle: party.title ?? '',
          partySubtitle: party.subtitle ?? '',
          themeId: resolvedThemeId,
          customizationSettings: resolveLoadedCustomizationSettings(
            resolvedThemeId,
            party.customizationSettings,
          ),
        });
      } catch {
        if (cancelled) {
          return;
        }

        const { themeId, customizationSettings } = resolveThemeFromMeta(
          partyThemeId,
          partyCustomizationSettings,
        );
        usePartyPreviewDraftStore.getState().setDraft({
          partyName: projectName || '',
          partyTitle: '',
          partySubtitle: '',
          themeId,
          customizationSettings,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [linkedParty, isAuth, projectName, partyThemeId, partyCustomizationSettings]);
}
