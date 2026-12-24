import React from 'react';

import type { PartyDisplayData } from '../../types';

import { CurrentTrackDisplay } from './CurrentTrackDisplay';

export const PartyPlayer: React.FC<{ data: PartyDisplayData }> = ({ data }) => (
  <div className="party-display-player">
    <CurrentTrackDisplay
      playbackState={data.playbackState || null}
      playlist={data.playlist}
      themeId={data.themeId}
    />
  </div>
);
