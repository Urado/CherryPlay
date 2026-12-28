import React from 'react';

import { getPartyThemeOrDefault } from '../../themes';
import type { PartyDisplayData, PlayerItem } from '../../types';

export interface PartyDisplayProps {
  data: PartyDisplayData;
  renderTrackAccessory?: (item: PlayerItem, isCancelled: boolean) => React.ReactNode;
  renderPlaylistEnd?: React.ReactNode;
}

export const PartyDisplay: React.FC<PartyDisplayProps> = ({
  data,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  const theme = getPartyThemeOrDefault(data.themeId);
  const ThemePartyDisplay = theme.components.PartyDisplay;

  return (
    <ThemePartyDisplay
      data={data}
      renderTrackAccessory={renderTrackAccessory}
      renderPlaylistEnd={renderPlaylistEnd}
    />
  );
};
