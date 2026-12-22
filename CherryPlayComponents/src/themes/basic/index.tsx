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

import { BasicThemeCustomizationEditor } from './CustomizationEditor';
import { BASIC_THEME_CUSTOMIZATION_OPTION_KEYS } from './palette';
import { resolveBasicQrStyle } from './qrStyle';
import { resolveBasicThemeSettings } from './settings';

export const BasicPartyDisplay: React.FC<BasePartyDisplayProps> = ({ data }) => {
  const themeVars = resolveBasicThemeSettings(data.customizationSettings);

  return (
    <PartyPage themeId={data.themeId} style={themeVars}>
      <PartyHeader data={data} />
      <PartyContent>
        {data.showPlayer !== false && <PartyPlayer data={data} />}
        <PartyPlaylist data={data} />
      </PartyContent>
    </PartyPage>
  );
};

export { BasicThemeCustomizationEditor } from './CustomizationEditor';
export * from './palette';

export const BasicTheme: PartyTheme = {
  id: 'basic',
  name: 'Базовый',
  description: 'Лаконичный стиль с настраиваемой цветовой палитрой.',
  cssPath: './basic/index.css',
  qrStyle: { foreground: '#263143', background: '#f8fbff', accent: '#6179c8', frame: 'simple' },
  customizationOptions: [...BASIC_THEME_CUSTOMIZATION_OPTION_KEYS],
  resolveQrStyle: resolveBasicQrStyle,
  components: {
    PartyDisplay: BasicPartyDisplay,
    PlaylistView,
    CurrentTrackDisplay,
    PartyInfoDisplay,
    CustomizationEditor: BasicThemeCustomizationEditor,
  },
};
