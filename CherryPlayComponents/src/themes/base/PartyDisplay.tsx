import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import { usePartyThemeVars } from '../../core/hooks/usePartyThemeVars';
import { PartyDisplayData } from '../../types';

import { CurrentTrackDisplay } from './CurrentTrackDisplay';
import { PlaylistView } from './PlaylistView';
import '../../components/PartyDisplay/PartyDisplay.css';

export interface BasePartyDisplayProps {
  data: PartyDisplayData;
  className?: string;
  showPlayer?: boolean;
  renderTrackAccessory?: (item: import('../../types').PlayerItem, isCancelled: boolean) => React.ReactNode;
  renderPlaylistEnd?: React.ReactNode;
}

export const resolveGroupDisplayDepth = (settings: Record<string, unknown> | undefined): number => {
  const value = settings?.groupDisplayDepth;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10
    ? value
    : 3;
};

export const PartyDisplay: React.FC<BasePartyDisplayProps> = ({
  data,
  className = '',
  showPlayer = true,
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  const themeVars = usePartyThemeVars(data.themeId, data.customizationSettings);
  const groupDisplayDepth = resolveGroupDisplayDepth(data.customizationSettings);

  return (
    <div className={`party-display ${className}`} data-theme={data.themeId} style={themeVars}>
      <main className="party-display-main">
        <div className="party-display-header">
          <div className="party-display-header-text">
            <h1 className="party-display-title">{data.partyName}</h1>
            {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
            <PartySessionIndicator status={data.viewerStatus} />
          </div>
        </div>
        <div className="party-display-container">
          {showPlayer && (
            <div className="party-display-player">
              <CurrentTrackDisplay
                playbackState={data.playbackState || null}
                playlist={data.playlist}
                themeId={data.themeId}
              />
            </div>
          )}
          <div className="party-display-playlist-wrapper">
            <div className="party-display-playlist">
              <PlaylistView
                playlist={data.playlist}
                currentTrackId={data.playbackState?.currentTrackId || null}
                playedTrackIds={data.playbackState?.playedTrackIds || []}
                disabledTrackIds={data.playbackState?.disabledTrackIds || []}
                disabledGroupIds={data.playbackState?.disabledGroupIds || []}
                groupDisplayDepth={groupDisplayDepth}
                isSessionActive={data.isSessionActive}
                themeId={data.themeId}
                renderTrackAccessory={renderTrackAccessory}
                renderPlaylistEnd={renderPlaylistEnd}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
