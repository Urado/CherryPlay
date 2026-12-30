import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import type { PartyDisplayData } from '../../types';

export const PartyHeaderWithIcon: React.FC<{
  data: PartyDisplayData;
  icon: React.ReactNode;
}> = ({ data, icon }) => (
  <header className="party-display-header party-display-header-with-icon">
    {icon}
    <div className="party-display-header-text">
      <h1 className="party-display-title">{data.partyName}</h1>
      {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
      <PartySessionIndicator status={data.viewerStatus} />
    </div>
  </header>
);
