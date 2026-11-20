import { AdaptiveSearchInput, Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLibraryStore } from './libraryDomainStore';
import { getLibraryVisibleTagCount } from './libraryTagCapacity';
import { LibraryTagPicker } from './LibraryTagPicker';
import { LibraryTrackRow } from './LibraryTrackRow';
import { LibraryWorkspaceHeader } from './LibraryWorkspaceHeader';
import './LibraryView.css';

interface LibraryViewProps {
  workspaceId: WorkspaceId;
  zoneId: string;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ workspaceId }) => {
  const {
    ready,
    tracks,
    availableTags,
    tagTypesByName,
    selectedTrackId,
    selectTrack,
    chooseCatalog,
    importFile,
    refresh,
    assignTag,
    createTag,
    removeTag,
    removeGroupTag,
    groupTagsByGroupId,
    busy,
    error,
  } = useLibraryStore();
  const [query, setQuery] = useState('');
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });
  const [filterTags, setFilterTags] = useState<string[]>([]);
  useEffect(() => {
    if (ready) void refresh().catch(() => undefined);
  }, [ready, refresh]);
  const filteredTracks = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return tracks.filter(
      (track) =>
        track.title.toLocaleLowerCase().includes(normalizedQuery) &&
        filterTags.every((tag) => track.tags.includes(tag)),
    );
  }, [filterTags, query, tracks]);
  const [visibleTagCount, setVisibleTagCount] = useState(2);
  const workspaceRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setVisibleTagCount(getLibraryVisibleTagCount(entry.contentRect.width));
    });
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={workspaceRef} className="library-workspace">
      <LibraryWorkspaceHeader title="Библиотека" trackCount={filteredTracks.length} />
      <div className="library-workspace__filters">
        <div className="library-workspace__search">
          <AdaptiveSearchInput
            className="library-workspace__search-input"
            label="Поиск по названию"
            type="search"
            placeholder="Найти трек…"
            value={query}
            onValueChange={setQuery}
          />
        </div>
        <LibraryTagPicker
          label="Теги"
          tags={availableTags}
          selectedTags={filterTags}
          tagTypesByName={tagTypesByName}
          onToggle={(tag) =>
            setFilterTags((current) =>
              current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
            )
          }
        />
        <div className="library-workspace__actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void chooseCatalog().catch(() => undefined)}
          >
            Открыть библиотеку
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!ready || busy}
            onClick={() => void importFile().catch(() => undefined)}
          >
            Добавить аудиофайл
          </Button>
        </div>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="library-workspace__content">
        <div className="library-track-list">
          <div className="library-workspace__columns" aria-hidden="true">
            <span />
            <span>BPM</span>
            <span>Размер</span>
            <span>Трек</span>
            <span>Танец</span>
            <span>Теги</span>
            <span>Длительность</span>
          </div>
          {!ready && (
            <div className="library-workspace__empty" role="status">
              Откройте папку библиотеки
            </div>
          )}
          {ready &&
            filteredTracks.map((track) => (
              <LibraryTrackRow
                key={track.id}
                track={track}
                visibleTagCount={visibleTagCount}
                availableTags={availableTags}
                tagTypesByName={tagTypesByName}
                sharedTags={
                  track.versionGroupId ? (groupTagsByGroupId[track.versionGroupId] ?? []) : []
                }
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
                onCreateTag={(tag, type) =>
                  void createTag(track.id, tag, type).catch(() => undefined)
                }
                onToggleTag={(tag) =>
                  void (
                    track.tags.includes(tag) ? removeTag(track.id, tag) : assignTag(track.id, tag)
                  ).catch(() => undefined)
                }
                onToggleSharedTag={(tag) => {
                  if (track.versionGroupId)
                    void removeGroupTag(track.versionGroupId, tag).catch(() => undefined);
                }}
              />
            ))}
          {ready && filteredTracks.length === 0 && (
            <div className="library-workspace__empty" role="status">
              Библиотека пуста
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
