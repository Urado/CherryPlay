import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import type { PartyDisplayData } from '../../types';

import {
  resolveWinterCrossStepImage,
  WINTER_CROSS_STEP_TITLE_IMAGE,
} from './settings';

interface WinterCrossStepPartyHeaderProps {
  data: PartyDisplayData;
  imageUrl: string;
}

export const WinterCrossStepPartyHeader: React.FC<WinterCrossStepPartyHeaderProps> = ({
  data,
  imageUrl,
}) => {
  const titleImageUrl = resolveWinterCrossStepImage(
    WINTER_CROSS_STEP_TITLE_IMAGE,
    WINTER_CROSS_STEP_TITLE_IMAGE,
  );

  return (
    <header className="party-display-header winter-cross-step-header">
      <h1 className="winter-cross-step-visually-hidden">{data.partyName}</h1>
      <img className="winter-cross-step-header-emblem" src={imageUrl} alt="" aria-hidden="true" />
      <div className="winter-cross-step-header-copy">
        <img
          className="winter-cross-step-header-title"
          src={titleImageUrl}
          alt=""
          aria-hidden="true"
        />
        {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
        <PartySessionIndicator status={data.viewerStatus} />
      </div>
    </header>
  );
};
