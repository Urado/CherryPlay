import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { partyViewerStatusFromId } from '../constants/partyViewerStatus';
import type { PartyDisplayData } from '../types';

import { PartyDisplay as BasePartyDisplay } from './sharedThemeComponents/PartyDisplay';

import { getPartyTheme, type PartyThemeId } from '.';

describe('simple theme compositions', () => {
  it.each<PartyThemeId>(['basic', 'cyberpunk', 'sakura', 'art-deco'])(
    'preserves base page markup for %s',
    (themeId) => {
      const data: PartyDisplayData = {
        partyId: 'party',
        partyName: 'Party',
        subtitle: 'Subtitle',
        themeId,
        playlist: { items: [], totalDuration: 0, totalTracks: 0 },
        isSessionActive: true,
        viewerStatus: partyViewerStatusFromId('live'),
      };
      const ThemeDisplay = getPartyTheme(themeId)!.components.PartyDisplay;

      expect(ThemeDisplay).not.toBe(BasePartyDisplay);
      expect(renderToStaticMarkup(<ThemeDisplay data={data} />)).toBe(
        renderToStaticMarkup(<BasePartyDisplay data={data} />),
      );
      expect(
        renderToStaticMarkup(<ThemeDisplay data={{ ...data, showPlayer: false }} />),
      ).not.toContain('party-display-player');
    },
  );
});
