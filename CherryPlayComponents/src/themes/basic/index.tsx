import React from 'react';

import type { PartyTheme } from '..';
import { createQrDisplay } from '../../components/PartyQrCode/createQrDisplay';
import { usePartyThemeVars } from '../../core/hooks/usePartyThemeVars';
import { PartyContent } from '../sharedThemeComponents/PartyContent';
import type { BasePartyDisplayProps } from '../sharedThemeComponents/PartyDisplay';
import { PartyHeader } from '../sharedThemeComponents/PartyHeader';
import { PartyInfoDisplay } from '../sharedThemeComponents/PartyInfoDisplay';
import { PartyPage } from '../sharedThemeComponents/PartyPage';
import { PartyPlayer } from '../sharedThemeComponents/PartyPlayer';
import { PartyPlaylist } from '../sharedThemeComponents/PartyPlaylist';

import { BasicThemeCustomizationEditor } from './CustomizationEditor';
import { BASIC_THEME_CUSTOMIZATION_OPTION_KEYS } from './palette';
import { resolveBasicQrStyle } from './qrStyle';

export const BasicPartyDisplay: React.FC<BasePartyDisplayProps> = ({
  data,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  const themeVars = usePartyThemeVars('basic', data.customizationSettings);

  return (
    <PartyPage themeId={data.themeId} style={themeVars}>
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

export { BasicThemeCustomizationEditor } from './CustomizationEditor';
export * from './palette';

export const BasicTheme: PartyTheme = {
  id: 'basic',
  name: 'Базовый',
  description: 'Лаконичный стиль с настраиваемой цветовой палитрой.',
  cssPath: './basic/index.css',
  customizationOptions: [...BASIC_THEME_CUSTOMIZATION_OPTION_KEYS],
  components: {
    QrDisplay: createQrDisplay(resolveBasicQrStyle),
    PartyDisplay: BasicPartyDisplay,
    PartyInfoDisplay,
    CustomizationEditor: BasicThemeCustomizationEditor,
  },
};
