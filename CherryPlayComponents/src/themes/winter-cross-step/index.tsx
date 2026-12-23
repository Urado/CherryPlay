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
  resolveWinterCrossStepImage,
  WINTER_CROSS_STEP_BACKGROUND_IMAGE,
  WINTER_CROSS_STEP_EMBLEM_IMAGE,
} from './settings';

const WINTER_CROSS_STEP_QR_STYLE = {
  foreground: '#2a0a3b',
  background: '#fff8ef',
  accent: '#e84e84',
  frame: 'spring',
};

const WinterCrossStepQrDisplay: React.FC<PartyQrDisplayProps> = ({ value, title }) => (
  <PartyQrCode
    value={value}
    title={title}
    style={WINTER_CROSS_STEP_QR_STYLE}
    logoSrc={resolveWinterCrossStepImage(WINTER_CROSS_STEP_EMBLEM_IMAGE, WINTER_CROSS_STEP_EMBLEM_IMAGE)}
  />
);

export const WinterCrossStepPartyDisplay: React.FC<BasePartyDisplayProps> = ({ data }) => {
  const backgroundImageUrl = resolveWinterCrossStepImage(
    WINTER_CROSS_STEP_BACKGROUND_IMAGE,
    WINTER_CROSS_STEP_BACKGROUND_IMAGE,
  );
  const headerImageUrl = resolveWinterCrossStepImage(
    WINTER_CROSS_STEP_EMBLEM_IMAGE,
    WINTER_CROSS_STEP_EMBLEM_IMAGE,
  );
  const quotedBackgroundImageUrl = JSON.stringify(backgroundImageUrl);

  return (
    <PartyPage
      themeId={data.themeId}
      style={{
        backgroundImage: `linear-gradient(135deg, rgb(24 4 41 / 64%), rgb(24 4 41 / 78%)), url(${quotedBackgroundImageUrl})`,
        backgroundPosition: 'center',
        backgroundSize: 'cover',
      }}
    >
      <WinterCrossStepPartyHeader data={data} imageUrl={headerImageUrl} />
      <PartyContent>
        {data.showPlayer !== false && <PartyPlayer data={data} />}
        <PartyPlaylist data={data} />
      </PartyContent>
    </PartyPage>
  );
};

export const WinterCrossStepTheme: PartyTheme = {
  id: 'winter-cross-step',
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
