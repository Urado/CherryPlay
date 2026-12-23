import type { PartyTrackDisplaySettings, ProjectItem } from '@core/types/project';
import type { AimpPlaylistSnapshotDto } from '@shared/contracts/aimp';
import { convertAimpPlaylistForApi } from '@shared/utils/aimpStreamingAdapter';
import { applyPartyGroupDisplayDepth } from '@shared/utils/partyGroupDisplay';
import { convertPlaylistForApi } from '@shared/utils/partyUtils';

import type { PlaylistForApiPayload } from './PlaybackBroadcastSource';

export type PartyPlaylistSource = 'aimp' | 'project';

export const resolvePlaylistSource = (params: {
  streamingSource: string;
  aimpPlaylistSnapshot: AimpPlaylistSnapshotDto | null;
}): PartyPlaylistSource => {
  if (
    params.streamingSource === 'aimp' &&
    params.aimpPlaylistSnapshot != null &&
    params.aimpPlaylistSnapshot.tracks.length > 0
  ) {
    return 'aimp';
  }
  return 'project';
};

export const buildPlaylistForApiPayload = (params: {
  streamingSource: string;
  aimpPlaylistSnapshot: AimpPlaylistSnapshotDto | null;
  items: ProjectItem[];
  partyTrackDisplay: PartyTrackDisplaySettings;
  groupDisplayDepth?: number;
  partyThemeId?: string;
}): PlaylistForApiPayload => {
  const { streamingSource, aimpPlaylistSnapshot, items, partyTrackDisplay, groupDisplayDepth, partyThemeId } = params;
  if (
    resolvePlaylistSource({ streamingSource, aimpPlaylistSnapshot }) === 'aimp' &&
    aimpPlaylistSnapshot
  ) {
    const playlist = convertAimpPlaylistForApi(aimpPlaylistSnapshot, partyTrackDisplay);
    return {
      ...playlist,
      items: partyThemeId === 'spring-cross-step'
        ? playlist.items
        : applyPartyGroupDisplayDepth(playlist.items, groupDisplayDepth),
    };
  }
  const playlist = convertPlaylistForApi(items, partyTrackDisplay);
  return {
    ...playlist,
    items: partyThemeId === 'spring-cross-step'
      ? playlist.items
      : applyPartyGroupDisplayDepth(playlist.items, groupDisplayDepth),
  };
};
