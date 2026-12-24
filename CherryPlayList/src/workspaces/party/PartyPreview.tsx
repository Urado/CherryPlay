import {
  PartyDisplay,
  PartyDisplayData,
  PartyPlaylistData,
  PlaybackState,
  partyViewerStatusFromId,
  type PartyThemeId,
  type CustomizationSettings,
  type PartyViewerStatusId,
} from '@cherryplay/components';
import type { PartyLifecycleState } from '@shared/services/partyService';
import React, { useMemo } from 'react';

import { isPlaybackLiveActive, resolvePreviewViewerStatusId } from './partyPreviewLifecycle';

import './PartyPreview.css';

interface PartyPreviewProps {
  playlist: PartyPlaylistData;
  themeId: PartyThemeId;
  customizationSettings?: CustomizationSettings<PartyThemeId>;
  groupDisplayDepth?: number;
  playbackState?: PlaybackState | null;
  partyName?: string;
  subtitle?: string;
  partyId?: string;
  previewLifecycleState?: PartyLifecycleState | null;
  previewViewerStatusOverride?: PartyViewerStatusId | null;
}

export const PartyPreview: React.FC<PartyPreviewProps> = ({
  playlist,
  themeId,
  customizationSettings = {},
  groupDisplayDepth,
  playbackState = null,
  partyName = 'Как видят гости',
  subtitle,
  partyId = 'preview',
  previewLifecycleState = null,
  previewViewerStatusOverride = null,
}) => {
  const viewerStatusId =
    previewViewerStatusOverride ??
    resolvePreviewViewerStatusId(playbackState, previewLifecycleState);

  const displayData: PartyDisplayData<PartyThemeId> = useMemo(
    () => ({
      partyId,
      partyName,
      subtitle: subtitle ?? undefined,
      themeId,
      customizationSettings: customizationSettings,
      groupDisplayDepth,
      playlist,
      playbackState: playbackState || null,
      showPlayer: isPlaybackLiveActive(playbackState),
      isSessionActive: isPlaybackLiveActive(playbackState),
      viewerStatus: partyViewerStatusFromId(viewerStatusId),
    }),
    [
      partyId,
      partyName,
      subtitle,
      themeId,
      customizationSettings,
      groupDisplayDepth,
      playlist,
      playbackState,
      viewerStatusId,
    ],
  );

  return (
    <div className="party-preview">
      <PartyDisplay data={displayData} />
    </div>
  );
};
