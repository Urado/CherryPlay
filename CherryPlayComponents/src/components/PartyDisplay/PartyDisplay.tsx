import React from 'react';

import { getPartyThemeOrDefault } from '../../themes';
import { PartyDisplayData } from '../../types';

export interface PartyDisplayProps {
  data: PartyDisplayData;
}

export const PartyDisplay: React.FC<PartyDisplayProps> = ({ data }) => {
  const theme = getPartyThemeOrDefault(data.themeId);
  const ThemePartyDisplay = theme.components.PartyDisplay;

  return <ThemePartyDisplay data={data} />;
};
