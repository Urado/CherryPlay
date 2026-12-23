import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const getPartyPlaylist = vi.fn();
const getPublicParty = vi.fn();

vi.mock('../services/partyApiService', () => ({
  partyApiService: { getPartyPlaylist, getPublicParty, getFirstPartyPlaylist: vi.fn() },
}));

describe('party display settings', () => {
  it('keeps theme settings without exposing a party depth setting', async () => {
    getPartyPlaylist.mockResolvedValue({ items: [], totalDuration: 0, totalTracks: 0 });
    getPublicParty.mockResolvedValue({
      id: 'party',
      name: 'Party',
      partyThemeId: 'basic',
      groupDisplayDepth: 0,
      customizationSettings: { groupDisplayDepth: 9 },
      partyDisplayStatus: 'scheduled',
    });
    const { usePartyState } = await import('./usePartyState');
    const { result } = renderHook(() => usePartyState({ shortCode: 'test' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).not.toHaveProperty('groupDisplayDepth');
  });
});
