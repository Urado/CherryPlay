import React from 'react';

import type { PartyDisplayData, PlayerItem } from '../../types';

import { resolveGroupDisplayDepth } from './PartyDisplay';
import { PlaylistView } from './PlaylistView';

export interface PartyPlaylistProps {
  data: PartyDisplayData;
  renderTrackAccessory?: (item: PlayerItem, isCancelled: boolean) => React.ReactNode;
  renderPlaylistEnd?: React.ReactNode;
}

export const PartyPlaylist: React.FC<PartyPlaylistProps> = ({
  data,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => (
  <div className="party-display-playlist-wrapper">
    <div className="party-display-playlist">
      <PlaylistView
        playlist={data.playlist}
        currentTrackId={data.playbackState?.currentTrackId || null}
        playedTrackIds={data.playbackState?.playedTrackIds || []}
        disabledTrackIds={data.playbackState?.disabledTrackIds || []}
        disabledGroupIds={data.playbackState?.disabledGroupIds || []}
        groupDisplayDepth={data.groupDisplayDepth === undefined ? Number.POSITIVE_INFINITY : resolveGroupDisplayDepth({ groupDisplayDepth: data.groupDisplayDepth })}
        isSessionActive={data.isSessionActive}
        themeId={data.themeId}
        renderTrackAccessory={renderTrackAccessory}
        renderPlaylistEnd={renderPlaylistEnd}
      />
    </div>
  </div>
);
