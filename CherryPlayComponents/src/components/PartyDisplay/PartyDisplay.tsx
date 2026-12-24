import React from 'react';

import { getPartyThemeOrDefault } from '../../themes';
import { PartyDisplayData } from '../../types';

export interface PartyDisplayProps {
  data: PartyDisplayData;
  showPlayer?: boolean;
}

export const PartyDisplay: React.FC<PartyDisplayProps> = ({ data, showPlayer }) => {
  const theme = getPartyThemeOrDefault(data.themeId);
  const ThemePartyDisplay = theme.components.PartyDisplay;

  return <ThemePartyDisplay data={showPlayer === undefined ? data : { ...data, showPlayer }} />;
};
