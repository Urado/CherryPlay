import React from 'react';

import { PartySessionIndicator } from '../../components/PartySessionIndicator/PartySessionIndicator';
import { usePartyThemeVars } from '../../core/hooks/usePartyThemeVars';
import { PartyDisplayData } from '../../types';

import { CurrentTrackDisplay } from './CurrentTrackDisplay';
import { PlaylistView } from './PlaylistView';
import '../../components/PartyDisplay/PartyDisplay.css';

export interface NewYearPartyDisplayProps {
  data: PartyDisplayData;
  className?: string;
  showPlayer?: boolean;
}

export const PartyDisplay: React.FC<NewYearPartyDisplayProps> = ({
  data,
  className = '',
  showPlayer = data.showPlayer ?? true,
}) => {
  const themeVars = usePartyThemeVars(data.themeId, data.customizationSettings);

  return (
    <div
      className={`party-display party-display--new-year ${className}`}
      data-theme="new-year"
      style={themeVars}
    >
      <div className="new-year-backdrop" aria-hidden="true" />
      <main className="party-display-main party-display-main--new-year">
        <header className="party-display-header">
          <div className="party-display-header-text">
            <h1 className="party-display-title">{data.partyName}</h1>
            {data.subtitle && <p className="party-display-subtitle">{data.subtitle}</p>}
            <PartySessionIndicator status={data.viewerStatus} />
          </div>
        </header>
        {showPlayer && (
          <div className="party-display-player">
            <CurrentTrackDisplay
              playbackState={data.playbackState ?? null}
              playlist={data.playlist}
              themeId="new-year"
            />
          </div>
        )}
        <div className="party-display-playlist-wrapper">
          <PlaylistView
            playlist={data.playlist}
            currentTrackId={data.playbackState?.currentTrackId ?? null}
            playedTrackIds={data.playbackState?.playedTrackIds ?? []}
            disabledTrackIds={data.playbackState?.disabledTrackIds ?? []}
            disabledGroupIds={data.playbackState?.disabledGroupIds ?? []}
            isSessionActive={data.isSessionActive}
            themeId="new-year"
          />
        </div>
      </main>
    </div>
  );
};
