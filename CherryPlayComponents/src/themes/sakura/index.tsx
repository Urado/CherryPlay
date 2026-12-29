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

import { SakuraThemeCustomizationEditor } from './CustomizationEditor';

export const SakuraPartyDisplay: React.FC<BasePartyDisplayProps> = ({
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

export const SakuraTheme: PartyTheme = {
  id: 'sakura',
  name: 'Sakura',
  description: 'Пастельный стиль с мягкими розовыми оттенками.',
  cssPath: './sakura/index.css',
  customizationOptions: [],
  components: {
    QrDisplay: createQrDisplay(() => ({
      foreground: '#51213c',
      background: '#fff8fb',
      accent: '#df7fa5',
      frame: 'petal',
    })),
    PartyDisplay: SakuraPartyDisplay,
    PartyInfoDisplay,
    CustomizationEditor: SakuraThemeCustomizationEditor,
  },
};
