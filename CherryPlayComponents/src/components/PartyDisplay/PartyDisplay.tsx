import React from 'react';

import { getPartyThemeOrDefault } from '../../themes';
import { PartyDisplayData } from '../../types';

export interface PartyDisplayProps {
  data: PartyDisplayData;
  className?: string;
  showPlayer?: boolean;
  renderTrackAccessory?: (item: import('../../types').PlayerItem, isCancelled: boolean) => React.ReactNode;
  renderPlaylistEnd?: React.ReactNode;
}

export const PartyDisplay: React.FC<PartyDisplayProps> = ({
  data,
  className = '',
  showPlayer = true,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  const theme = getPartyThemeOrDefault(data.themeId);
  const ThemePartyDisplay = theme.components.PartyDisplay;

  return (
    <ThemePartyDisplay
      data={data}
      className={className}
      showPlayer={showPlayer}
      renderTrackAccessory={renderTrackAccessory}
      renderPlaylistEnd={renderPlaylistEnd}
    />
  );
};
