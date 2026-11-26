import { AdaptiveSearchInput, Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLibraryWorkflowWindow } from '../../app/components/LibraryWorkflowWindowHost';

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
    refresh,
    assignTag,
    createTag,
    removeTag,
    removeGroupTag,
    groupTagsByGroupId,
    workflowLocked,
    error,
  } = useLibraryStore();
  const { openLibraryWorkflow, isDocked } = useLibraryWorkflowWindow();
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
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const [rowHeight, setRowHeight] = useState(40);
  const overscan = 8;
  const windowSize = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
  const startIndex = Math.min(
    Math.max(0, Math.floor(scrollTop / rowHeight) - overscan),
    Math.max(0, filteredTracks.length - windowSize),
  );
  const endIndex = Math.min(filteredTracks.length, startIndex + windowSize);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = 0;
    setScrollTop(0);
  }, [query, filterTags]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const row = list.querySelector<HTMLElement>('.library-track-row');
    const measure = () => {
      if (list.clientHeight > 0) setViewportHeight(list.clientHeight);
      if (row) {
        const height = row.getBoundingClientRect().height;
        const margin = Number.parseFloat(window.getComputedStyle(row).marginBottom) || 0;
        if (height > 0) setRowHeight(height + margin);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    if (row) observer.observe(row);
    return () => observer.disconnect();
  }, [startIndex, filteredTracks.length, ready]);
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
          {!isDocked && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openLibraryWorkflow(null, workspaceId)}
            >
              Открыть импорт
            </Button>
          )}
        </div>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="library-workspace__content">
        <div
          ref={listRef}
          className="library-track-list"
          role="region"
          aria-label="Треки библиотеки"
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        >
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
          {ready && <div aria-hidden="true" style={{ height: startIndex * rowHeight }} />}
          {ready &&
            filteredTracks.slice(startIndex, endIndex).map((track) => (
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
                onCreateTag={
                  workflowLocked
                    ? undefined
                    : (tag, type) => void createTag(track.id, tag, type).catch(() => undefined)
                }
                onToggleTag={
                  workflowLocked
                    ? undefined
                    : (tag) =>
                        void (
                          track.tags.includes(tag)
                            ? removeTag(track.id, tag)
                            : assignTag(track.id, tag)
                        ).catch(() => undefined)
                }
                onToggleSharedTag={
                  workflowLocked || !track.versionGroupId
                    ? undefined
                    : (tag) => {
                        const groupId = track.versionGroupId;
                        if (groupId) void removeGroupTag(groupId, tag).catch(() => undefined);
                      }
                }
              />
            ))}
          {ready && (
            <div
              aria-hidden="true"
              style={{ height: (filteredTracks.length - endIndex) * rowHeight }}
            />
          )}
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
