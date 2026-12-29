import React from 'react';

import type { PartyTheme } from '..';
import { createQrDisplay } from '../../components/PartyQrCode/createQrDisplay';
import { PartyContent } from '../sharedThemeComponents/PartyContent';
import type { BasePartyDisplayProps } from '../sharedThemeComponents/PartyDisplay';
import { PartyHeader } from '../sharedThemeComponents/PartyHeader';
import { PartyInfoDisplay } from '../sharedThemeComponents/PartyInfoDisplay';
import { PartyPage } from '../sharedThemeComponents/PartyPage';
import { PartyPlayer } from '../sharedThemeComponents/PartyPlayer';
import { PartyPlaylist } from '../sharedThemeComponents/PartyPlaylist';

import { CyberpunkThemeCustomizationEditor } from './CustomizationEditor';

export const CyberpunkPartyDisplay: React.FC<BasePartyDisplayProps> = ({
  data,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  return (
    <PartyPage themeId={data.themeId}>
      <PartyHeader data={data} />
      <PartyContent>
        {data.showPlayer !== false && <PartyPlayer data={data} />}
        <PartyPlaylist
          data={data}
          renderTrackAccessory={renderTrackAccessory}
          renderPlaylistEnd={renderPlaylistEnd}
        />
      </PartyContent>
    </PartyPage>
  );
};

export const CyberpunkTheme: PartyTheme = {
  id: 'cyberpunk',
  name: 'Cyberpunk',
  description: 'Футуристический стиль с неоновыми зелёными акцентами и свечением.',
  cssPath: './cyberpunk/index.css',
  customizationOptions: [],
  components: {
    QrDisplay: createQrDisplay(() => ({
      foreground: '#00ff00',
      background: '#0a0a0a',
      accent: '#00ff88',
      frame: 'neon',
    })),
    PartyDisplay: CyberpunkPartyDisplay,
    PartyInfoDisplay,
    CustomizationEditor: CyberpunkThemeCustomizationEditor,
  },
};
