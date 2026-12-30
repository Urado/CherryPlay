import React from 'react';

import type { PartyDisplayData } from '../../types';

import { resolveGroupDisplayDepth } from './PartyDisplay';
import { PlaylistView } from './PlaylistView';

export const PartyPlaylist: React.FC<{ data: PartyDisplayData }> = ({ data }) => (
  <div className="party-display-playlist-wrapper">
    <div className="party-display-playlist">
      <PlaylistView
        playlist={data.playlist}
        currentTrackId={data.playbackState?.currentTrackId || null}
        playedTrackIds={data.playbackState?.playedTrackIds || []}
        disabledTrackIds={data.playbackState?.disabledTrackIds || []}
        disabledGroupIds={data.playbackState?.disabledGroupIds || []}
        groupDisplayDepth={
          data.groupDisplayDepth === undefined
            ? Number.POSITIVE_INFINITY
            : resolveGroupDisplayDepth({ groupDisplayDepth: data.groupDisplayDepth })
        }
        isSessionActive={data.isSessionActive}
        themeId={data.themeId}
      />
    </div>
  </div>
);
