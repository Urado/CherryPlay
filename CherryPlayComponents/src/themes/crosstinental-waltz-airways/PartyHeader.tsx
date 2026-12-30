import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import type { PartyDisplayData } from '../../types';

interface CrosstinentalWaltzAirwaysPartyHeaderProps {
  data: PartyDisplayData;
  logoImageUrl: string;
}

export const CrosstinentalWaltzAirwaysPartyHeader: React.FC<
  CrosstinentalWaltzAirwaysPartyHeaderProps
> = ({ data, logoImageUrl }) => (
  <header className="party-display-header crosstinental-waltz-airways-header">
    <h1 className="crosstinental-waltz-airways-visually-hidden">{data.partyName}</h1>
    <img
      className="crosstinental-waltz-airways-logo"
      src={logoImageUrl}
      alt=""
      aria-hidden="true"
    />
    {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
    <PartySessionIndicator status={data.viewerStatus} />
  </header>
);
