import React, { useEffect, useState } from 'react';

import type { PartyDisplayData } from '../../types';
import { PartyHeaderWithIcon } from '../sharedThemeComponents/PartyHeaderWithIcon';

import {
  getWinterCrossStepHeaderImageFallback,
  resolveWinterCrossStepImage,
  WINTER_CROSS_STEP_EMBLEM_IMAGE,
} from './settings';

interface WinterCrossStepPartyHeaderProps {
  data: PartyDisplayData;
  imageUrl: string;
}

export const WinterCrossStepPartyHeader: React.FC<WinterCrossStepPartyHeaderProps> = ({
  data,
  imageUrl,
}) => {
  const [resolvedImageUrl, setResolvedImageUrl] = useState(imageUrl);
  const fallbackImageUrl = resolveWinterCrossStepImage(
    WINTER_CROSS_STEP_EMBLEM_IMAGE,
    WINTER_CROSS_STEP_EMBLEM_IMAGE,
  );

  useEffect(() => setResolvedImageUrl(imageUrl), [imageUrl]);

  return (
    <PartyHeaderWithIcon
      data={data}
      icon={
        <img
          className={`winter-cross-step-header-image${resolvedImageUrl === fallbackImageUrl ? ' winter-cross-step-header-image--emblem' : ''}`}
          src={resolvedImageUrl}
          alt=""
          aria-hidden="true"
          onError={() => {
            const nextImageUrl = getWinterCrossStepHeaderImageFallback(
              resolvedImageUrl,
              fallbackImageUrl,
            );
            if (nextImageUrl) setResolvedImageUrl(nextImageUrl);
          }}
        />
      }
    />
  );
};
