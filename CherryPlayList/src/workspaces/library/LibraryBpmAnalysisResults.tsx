import type { WorkspaceId } from '@core/types/workspace';
import { usePlaybackPreview } from '@shared/hooks';
import React from 'react';

import { useLibraryStore } from './libraryDomainStore';
import { LibraryTrackRow } from './LibraryTrackRow';
import { VirtualScanRows } from './VirtualScanRows';

interface Props {
  trackIds: readonly string[];
  workspaceId: WorkspaceId;
}

export const LibraryBpmAnalysisResults: React.FC<Props> = ({ trackIds, workspaceId }) => {
  const { tracks, tagTypesByName, selectedTrackId, selectTrack } = useLibraryStore();
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });
  const ids = new Set(trackIds);
  const analyzedTracks = tracks.filter((track) => ids.has(track.id));

  if (analyzedTracks.length === 0) return null;

  return (
    <section aria-label="Результаты определения BPM">
      <h3>Результаты определения BPM</h3>
      <VirtualScanRows>
        {analyzedTracks.map((track) => (
          <LibraryTrackRow
            key={track.id}
            track={track}
            tagTypesByName={tagTypesByName}
            isSelected={selectedTrackId === track.id}
            isActive={activeTrackId === track.id}
            isPlaying={activeTrackId === track.id && playerStatus === 'playing'}
            onSelect={selectTrack}
            onPlay={(item) =>
              startPlayback({
                id: item.id,
                path: item.audioFilePath ?? '',
                name: item.title,
                duration: item.durationSeconds,
              })
            }
            onPause={pausePlayback}
            allowProjectDrag={false}
          />
        ))}
      </VirtualScanRows>
    </section>
  );
};
