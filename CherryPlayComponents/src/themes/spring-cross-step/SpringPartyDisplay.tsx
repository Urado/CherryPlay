import React from 'react';

import type { PartyDisplayData } from '../../types';

import { PartyDisplay } from './PartyDisplay';

export const SpringPartyDisplay: React.FC<{ data: PartyDisplayData }> = ({ data }) => (
  <PartyDisplay data={data} showPlayer={data.showPlayer ?? true} />
);
