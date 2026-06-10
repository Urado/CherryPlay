import {
  PlaybackState,
  type CustomizationSettings,
  type PartyThemeId,
  type PartyPlaylistData,
} from '@cherryplay/components';
import { useMemo } from 'react';

import { normalizeTrackKeyForComparison } from '@shared/contracts/aimp';
import {
  useAimpStore,
  usePartyPreviewDraftStore,
  usePlayerAudioStore,
  useProjectStore,
  useSettingsStore,
} from '@shared/stores';
import {
  applyPartyTrackDisplayToComponentPlaylist,
  calculatePartyTotalDuration,
  canUseAimpLiveSnapshots,
  convertAimpPlaylistForApi,
  convertToComponentPlayerItems,
  countTotalTracks,
  createAimpPlaybackStateDto,
} from '@shared/utils';

export interface PartyPreviewModel {
  playlist: PartyPlaylistData;
  themeId: PartyThemeId;
  customizationSettings: CustomizationSettings<PartyThemeId>;
  playbackState: PlaybackState | null;
  partyName: string;
  subtitle: string | undefined;
}

export function usePartyPreviewModel(): PartyPreviewModel {
  const items = useProjectStore((state) => state.items);
  const partyTrackDisplay = useProjectStore((state) => state.meta.partyTrackDisplay);
  const streamingSource = useSettingsStore((state) => state.streamingSource);
  const aimpBridgeState = useAimpStore((state) => state.bridgeState);
  const sessionState = useProjectStore((state) => state.sessionState);

  const { partyName, partyTitle, partySubtitle, themeId, customizationSettings } =
    usePartyPreviewDraftStore();

  const { mode, currentTrackId, playedTrackIds, disabledTrackIds, disabledGroupIds } = useMemo(
    () => ({
      mode: sessionState.mode,
      currentTrackId: sessionState.currentTrackId,
      playedTrackIds: sessionState.playedTrackIds,
      disabledTrackIds: sessionState.disabledTrackIds,
      disabledGroupIds: sessionState.disabledGroupIds,
    }),
    [sessionState],
  );

  const {
    status: audioStatus,
    position: audioPosition,
    duration: audioDuration,
    volume: audioVolume,
  } = usePlayerAudioStore((state) => ({
    status: state.status,
    position: state.position,
    duration: state.duration,
    volume: state.volume,
  }));

  const componentItems = useMemo(() => {
    const converted = convertToComponentPlayerItems(items);
    const removePath = (playlistItems: typeof converted): typeof converted => {
      return playlistItems.map((item) => {
        if (item.type === 'track') {
          const { path: _path, ...trackWithoutPath } = item;
          return trackWithoutPath;
        }
        if (item.type === 'group' && item.items) {
          return {
            ...item,
            items: removePath(item.items),
          };
        }
        return item;
      });
    };
    return removePath(converted);
  }, [items]);

  const playlistData = useMemo(() => {
    if (
      streamingSource === 'aimp' &&
      aimpBridgeState.playlistSnapshot &&
      aimpBridgeState.playlistSnapshot.tracks.length > 0
    ) {
      const aimpPlaylist = convertAimpPlaylistForApi(aimpBridgeState.playlistSnapshot);
      return {
        items: aimpPlaylist.items,
        totalDuration: aimpPlaylist.totalDuration,
        totalTracks: aimpPlaylist.totalTracks,
      };
    }
    return {
      items: componentItems,
      totalDuration: calculatePartyTotalDuration(items),
      totalTracks: countTotalTracks(items),
    };
  }, [streamingSource, aimpBridgeState.playlistSnapshot, componentItems, items]);

  const playlist = useMemo(
    () => ({
      ...playlistData,
      items: applyPartyTrackDisplayToComponentPlaylist(playlistData.items, partyTrackDisplay),
    }),
    [playlistData, partyTrackDisplay],
  );

  const playbackState: PlaybackState | null = useMemo(() => {
    if (
      streamingSource === 'aimp' &&
      aimpBridgeState.liveStreamStarted &&
      canUseAimpLiveSnapshots(aimpBridgeState)
    ) {
      const dto = createAimpPlaybackStateDto(aimpBridgeState) as PlaybackState;
      const resolvedCurrentTrackId =
        dto.currentTrackId && aimpBridgeState.playlistSnapshot
          ? (() => {
              const normalized = normalizeTrackKeyForComparison(dto.currentTrackId!);
              const match = aimpBridgeState.playlistSnapshot!.tracks.find(
                (t) => normalizeTrackKeyForComparison(t.trackKey) === normalized,
              );
              return match ? match.trackKey : dto.currentTrackId;
            })()
          : dto.currentTrackId;
      return { ...dto, currentTrackId: resolvedCurrentTrackId };
    }
    if (mode !== 'session') {
      return null;
    }

    return {
      currentTrackId,
      status: audioStatus,
      position: audioPosition,
      duration: audioDuration,
      volume: audioVolume,
      mode: 'session',
      playedTrackIds,
      disabledTrackIds,
      disabledGroupIds,
      lastUpdatedAt: new Date().toISOString(),
    };
  }, [
    streamingSource,
    aimpBridgeState,
    mode,
    currentTrackId,
    audioStatus,
    audioPosition,
    audioDuration,
    audioVolume,
    playedTrackIds,
    disabledTrackIds,
    disabledGroupIds,
  ]);

  const displayPartyName = partyTitle.trim() || partyName || 'Превью вечеринки';
  const subtitle = partySubtitle.trim() || undefined;

  return {
    playlist,
    themeId,
    customizationSettings: customizationSettings as CustomizationSettings<PartyThemeId>,
    playbackState,
    partyName: displayPartyName,
    subtitle,
  };
}
