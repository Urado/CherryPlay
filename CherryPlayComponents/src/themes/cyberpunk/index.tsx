import React from 'react';

import type { PartyTheme } from '..';
import { CurrentTrackDisplay } from '../sharedThemeComponents/CurrentTrackDisplay';
import { PartyContent } from '../sharedThemeComponents/PartyContent';
import type { BasePartyDisplayProps } from '../sharedThemeComponents/PartyDisplay';
import { PartyHeader } from '../sharedThemeComponents/PartyHeader';
import { PartyInfoDisplay } from '../sharedThemeComponents/PartyInfoDisplay';
import { PartyPage } from '../sharedThemeComponents/PartyPage';
import { PartyPlayer } from '../sharedThemeComponents/PartyPlayer';
import { PartyPlaylist } from '../sharedThemeComponents/PartyPlaylist';
import { PlaylistView } from '../sharedThemeComponents/PlaylistView';

import { CyberpunkThemeCustomizationEditor } from './CustomizationEditor';

export const CyberpunkPartyDisplay: React.FC<BasePartyDisplayProps> = ({ data }) => {
  return (
    <PartyPage themeId={data.themeId}>
      <PartyHeader data={data} />
      <PartyContent>
        {data.showPlayer !== false && <PartyPlayer data={data} />}
        <PartyPlaylist data={data} />
      </PartyContent>
    </PartyPage>
  );
};

export const CyberpunkTheme: PartyTheme = {
  id: 'cyberpunk',
  name: 'Cyberpunk',
  description: 'Футуристический стиль с неоновыми зелёными акцентами и свечением.',
  cssPath: './cyberpunk/index.css',
  qrStyle: { foreground: '#00ff00', background: '#0a0a0a', accent: '#00ff88', frame: 'neon' },
  customizationOptions: [],
  components: {
    PartyDisplay: CyberpunkPartyDisplay,
    PlaylistView,
    CurrentTrackDisplay,
    PartyInfoDisplay,
    CustomizationEditor: CyberpunkThemeCustomizationEditor,
  },
};
