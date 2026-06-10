import { getDefaultCustomizationSettings, type PartyThemeId } from '@cherryplay/components';
import { create } from 'zustand';

export interface PartyPreviewDraft {
  partyName: string;
  partyTitle: string;
  partySubtitle: string;
  themeId: PartyThemeId;
  customizationSettings: Record<string, unknown>;
}

interface PartyPreviewDraftState extends PartyPreviewDraft {
  setDraft: (patch: Partial<PartyPreviewDraft>) => void;
  resetDraft: () => void;
}

const defaultThemeId: PartyThemeId = 'cyberpunk';

const defaultDraft: PartyPreviewDraft = {
  partyName: '',
  partyTitle: '',
  partySubtitle: '',
  themeId: defaultThemeId,
  customizationSettings: getDefaultCustomizationSettings(defaultThemeId) as Record<string, unknown>,
};

export const usePartyPreviewDraftStore = create<PartyPreviewDraftState>((set) => ({
  ...defaultDraft,
  setDraft: (patch) => set((state) => ({ ...state, ...patch })),
  resetDraft: () => set(defaultDraft),
}));
