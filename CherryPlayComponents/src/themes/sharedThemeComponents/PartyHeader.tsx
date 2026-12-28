import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import type { PartyDisplayData } from '../../types';

export const PartyHeader: React.FC<{ data: PartyDisplayData }> = ({ data }) => (
  <div className="party-display-header">
    <div className="party-display-header-text">
      <h1 className="party-display-title">{data.partyName}</h1>
      {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
      <PartySessionIndicator status={data.viewerStatus} />
    </div>
  </div>
);
