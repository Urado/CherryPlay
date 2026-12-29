import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import { usePartyThemeVars } from '../../core/hooks/usePartyThemeVars';
import type { PartyDisplayData, PlayerItem } from '../../types';

import { CurrentTrackDisplay } from './CurrentTrackDisplay';
import { PartyPlaylist } from './PartyPlaylist';

export interface BasePartyDisplayProps {
  data: PartyDisplayData;
  renderTrackAccessory?: (item: PlayerItem, isCancelled: boolean) => React.ReactNode;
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
  renderTrackAccessory,
  renderPlaylistEnd,
}) => {
  const themeVars = usePartyThemeVars(data.themeId, data.customizationSettings);

  return (
    <div className="party-display" data-theme={data.themeId} style={themeVars}>
      <main className="party-display-main">
        <div className="party-display-header">
          <div className="party-display-header-text">
            <h1 className="party-display-title">{data.partyName}</h1>
            {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
            <PartySessionIndicator status={data.viewerStatus} />
          </div>
        </div>
        <div className="party-display-container">
          {data.showPlayer !== false && (
            <div className="party-display-player">
              <CurrentTrackDisplay
                playbackState={data.playbackState || null}
                playlist={data.playlist}
                themeId={data.themeId}
              />
            </div>
          )}
          <PartyPlaylist
            data={data}
            renderTrackAccessory={renderTrackAccessory}
            renderPlaylistEnd={renderPlaylistEnd}
          />
        </div>
      </main>
    </div>
  );
};
