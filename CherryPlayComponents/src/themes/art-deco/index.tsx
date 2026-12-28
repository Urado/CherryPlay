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

import { ArtDecoThemeCustomizationEditor } from './CustomizationEditor';

export const ArtDecoPartyDisplay: React.FC<BasePartyDisplayProps> = ({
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

export const ArtDecoTheme: PartyTheme = {
  id: 'art-deco',
  name: 'Art Deco',
  description: 'Геометрический стиль ар-деко с золотистыми акцентами.',
  cssPath: './art-deco/index.css',
  customizationOptions: [],
  components: {
    QrDisplay: createQrDisplay(() => ({
      foreground: '#292015',
      background: '#fffaf0',
      accent: '#b58a3a',
      frame: 'deco',
    })),
    PartyDisplay: ArtDecoPartyDisplay,
    PartyInfoDisplay,
    CustomizationEditor: ArtDecoThemeCustomizationEditor,
  },
};
