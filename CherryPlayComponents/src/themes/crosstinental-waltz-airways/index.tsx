import React from 'react';

import type { PartyQrDisplayProps, PartyTheme } from '..';
import { PartyQrCode } from '../../components/PartyQrCode/PartyQrCode';
import { PartyContent } from '../sharedThemeComponents/PartyContent';
import type { BasePartyDisplayProps } from '../sharedThemeComponents/PartyDisplay';
import {
  PartyInfoDisplay,
  type BasePartyInfoDisplayProps,
} from '../sharedThemeComponents/PartyInfoDisplay';
import { PartyPage } from '../sharedThemeComponents/PartyPage';
import { PartyPlayer } from '../sharedThemeComponents/PartyPlayer';
import { PartyPlaylist } from '../sharedThemeComponents/PartyPlaylist';
import { resolveWinterCrossStepImage } from '../winter-cross-step/settings';

import { CrosstinentalWaltzAirwaysThemeCustomizationEditor } from './CustomizationEditor';
import { CrosstinentalWaltzAirwaysPartyHeader } from './PartyHeader';
import {
  CROSSTINENTAL_WALTZ_AIRWAYS_GLOBE_IMAGE,
  CROSSTINENTAL_WALTZ_AIRWAYS_LOGO_IMAGE,
} from './settings';

const CROSSTINENTAL_WALTZ_AIRWAYS_COLORS = {
  '--bg-primary': '#75518f',
  '--bg-secondary': '#6b4784',
  '--bg-tertiary': 'rgba(255, 255, 255, 0.14)',
  '--bg-hover': 'rgba(255, 255, 255, 0.1)',
  '--text-primary': '#ffffff',
  '--text-secondary': '#ffffff',
  '--text-tertiary': '#f3eaf8',
  '--accent-primary': '#ffffff',
  '--accent-primary-light': 'rgba(255, 255, 255, 0.2)',
  '--border-color': '#e5ca93',
  '--selected-bg': 'rgba(255, 255, 255, 0.15)',
  '--selected-border': '#e5ca93',
  '--canceled-track': '#ffffff',
  '--canceled-track-icon': '#845fa1',
};

const CROSSTINENTAL_WALTZ_AIRWAYS_QR_STYLE = {
  foreground: '#845fa1',
  background: '#ffffff',
  accent: '#e5ca93',
  frame: 'deco',
};

const CrosstinentalWaltzAirwaysQrDisplay: React.FC<PartyQrDisplayProps> = ({
  value,
  title,
}) => (
  <PartyQrCode
    value={value}
    title={title}
    style={CROSSTINENTAL_WALTZ_AIRWAYS_QR_STYLE}
    logoSrc={resolveWinterCrossStepImage(
      CROSSTINENTAL_WALTZ_AIRWAYS_GLOBE_IMAGE,
      CROSSTINENTAL_WALTZ_AIRWAYS_GLOBE_IMAGE,
    )}
  />
);

const CrosstinentalWaltzAirwaysInfoDisplay: React.FC<BasePartyInfoDisplayProps> = ({
  data,
  className,
}) => (
  <PartyInfoDisplay
    data={{ ...data, themeId: 'art-deco' }}
    className={['crosstinental-waltz-airways-info', className].filter(Boolean).join(' ')}
  />
);

export const CrosstinentalWaltzAirwaysPartyDisplay: React.FC<BasePartyDisplayProps> = ({
  data,
}) => {
  const logoImageUrl = resolveWinterCrossStepImage(
    CROSSTINENTAL_WALTZ_AIRWAYS_LOGO_IMAGE,
    CROSSTINENTAL_WALTZ_AIRWAYS_LOGO_IMAGE,
  );

  return (
    <PartyPage themeId={data.themeId}>
      <div
        className="crosstinental-waltz-airways-surface"
        data-theme="art-deco"
        style={CROSSTINENTAL_WALTZ_AIRWAYS_COLORS as React.CSSProperties}
      >
        <CrosstinentalWaltzAirwaysPartyHeader data={data} logoImageUrl={logoImageUrl} />
        <PartyContent>
          {data.showPlayer !== false && <PartyPlayer data={data} />}
          <PartyPlaylist data={data} />
        </PartyContent>
      </div>
    </PartyPage>
  );
};

export const CrosstinentalWaltzAirwaysTheme: PartyTheme = {
  id: 'crosstinental-waltz-airways',
  name: 'Crosstinental Waltz Airways',
  description: 'Геометрическая тема с золотым логотипом Crosstinental Waltz Airways.',
  cssPath: './crosstinental-waltz-airways/index.css',
  customizationOptions: [],
  components: {
    QrDisplay: CrosstinentalWaltzAirwaysQrDisplay,
    PartyDisplay: CrosstinentalWaltzAirwaysPartyDisplay,
    PartyInfoDisplay: CrosstinentalWaltzAirwaysInfoDisplay,
    CustomizationEditor: CrosstinentalWaltzAirwaysThemeCustomizationEditor,
  },
};
