import React from 'react';

import type { PartyQrDisplayProps, PartyTheme } from '..';
import { PartyQrCode } from '../../components/PartyQrCode/PartyQrCode';
import { PartyContent } from '../sharedThemeComponents/PartyContent';
import type { BasePartyDisplayProps } from '../sharedThemeComponents/PartyDisplay';
import { PartyInfoDisplay } from '../sharedThemeComponents/PartyInfoDisplay';
import { PartyPage } from '../sharedThemeComponents/PartyPage';
import { PartyPlayer } from '../sharedThemeComponents/PartyPlayer';
import { PartyPlaylist } from '../sharedThemeComponents/PartyPlaylist';

import { WinterCrossStepThemeCustomizationEditor } from './CustomizationEditor';
import { WinterCrossStepPartyHeader } from './PartyHeader';
import {
  WINTER_CROSS_STEP_BACKGROUND_ASSET_URL,
  WINTER_CROSS_STEP_EMBLEM_ASSET_URL,
  WINTER_CROSS_STEP_TITLE_ASSET_URL,
} from './settings';

const WINTER_CROSS_STEP_QR_STYLE = {
  foreground: '#f8f2ff',
  background: '#845fa1',
  accent: '#ffff00',
  frame: 'spring',
};

const WinterCrossStepQrDisplay: React.FC<PartyQrDisplayProps> = ({ value, title }) => (
  <PartyQrCode
    value={value}
    title={title}
    style={WINTER_CROSS_STEP_QR_STYLE}
    logoSrc={WINTER_CROSS_STEP_EMBLEM_ASSET_URL}
    logoSize={0.3}
    titleImageSrc={WINTER_CROSS_STEP_TITLE_ASSET_URL}
  />
);

export const WinterCrossStepPartyDisplay: React.FC<BasePartyDisplayProps> = ({ data, renderTrackAccessory, renderPlaylistEnd }) => {
  const backgroundImageUrl = WINTER_CROSS_STEP_BACKGROUND_ASSET_URL;
  const headerImageUrl = WINTER_CROSS_STEP_EMBLEM_ASSET_URL;
  const quotedBackgroundImageUrl = JSON.stringify(backgroundImageUrl);

  return (
    <PartyPage
      themeId={data.themeId}
    style={{
      backgroundImage: `linear-gradient(135deg, rgb(17 5 35 / 58%), rgb(17 5 35 / 78%)), url(${quotedBackgroundImageUrl})`,
        backgroundPosition: 'center',
        backgroundSize: 'cover',
      }}
    >
      <WinterCrossStepPartyHeader data={data} imageUrl={headerImageUrl} />
      <PartyContent>
        {data.showPlayer !== false && <PartyPlayer data={data} />}
        <PartyPlaylist data={data} renderTrackAccessory={renderTrackAccessory} renderPlaylistEnd={renderPlaylistEnd} />
      </PartyContent>
    </PartyPage>
  );
};

export const WinterCrossStepTheme: PartyTheme = {
  id: 'winter-cross-step-10',
  name: 'Зимний фестиваль кросс-степа',
  description: 'Фиолетовая праздничная тема юбилейного зимнего фестиваля кросс-степ вальса.',
  cssPath: './winter-cross-step/index.css',
  customizationOptions: [],
  components: {
    QrDisplay: WinterCrossStepQrDisplay,
    PartyDisplay: WinterCrossStepPartyDisplay,
    PartyInfoDisplay,
    CustomizationEditor: WinterCrossStepThemeCustomizationEditor,
  },
};
