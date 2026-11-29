import { AdaptiveSearchInput, Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { filterLibraryTracks } from '../../../Domains/Library/trackFilter';
import type { LibraryTrackFilter } from '../../../Domains/Library/trackFilter';
import { useLibraryWorkflowWindow } from '../../app/components/LibraryWorkflowWindowHost';

import { useLibraryStore } from './libraryDomainStore';
import { LibraryFilterPanel } from './LibraryFilterPanel';
import { getLibraryVisibleTagCount } from './libraryTagCapacity';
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
    busy,
    chooseCatalog,
    libraryDirectory,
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
  const [filters, setFilters] = useState<LibraryTrackFilter>({});
  const hasTracks = tracks.length > 0;
  const hasAdvancedFilters = Boolean(
    filters.bpm ||
    filters.tpm ||
    filters.timeSignatures?.length ||
    filters.danceTags?.length ||
    filters.otherTags?.length,
  );
  const hasActiveFilters = Boolean(query.trim() || hasAdvancedFilters);
  const resetFilters = () => {
    setQuery('');
    setFilters({});
  };
  const openCatalog = async () => {
    const status = await chooseCatalog().catch(() => undefined);
    if (status === 'created') openLibraryWorkflow('scan', workspaceId);
  };
  useEffect(() => {
    if (ready) void refresh().catch(() => undefined);
  }, [ready, refresh]);
  const filteredTracks = useMemo(
    () => filterLibraryTracks(tracks, { ...filters, query }),
    [filters, query, tracks],
  );
  const timeSignatures = useMemo(() => {
    const signatures = new Set(
      tracks.flatMap(({ timeSignature }) => (timeSignature ? [timeSignature] : [])),
    );
    return [...signatures].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [tracks]);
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
  }, [query, filters]);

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
      <LibraryWorkspaceHeader
        title="Библиотека"
        trackCount={filteredTracks.length}
        libraryDirectory={libraryDirectory}
      />
      {workflowLocked && (
        <div className="library-workspace__lock-notice" role="status">
          <p>Редактирование недоступно до завершения операции.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openLibraryWorkflow(null, workspaceId)}
          >
            Перейти к операции
          </Button>
        </div>
      )}
      {hasTracks && (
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
          {!isDocked && !workflowLocked && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openLibraryWorkflow(null, workspaceId)}
            >
              Открыть импорт
            </Button>
          )}
        </div>
      )}
      {hasTracks && (
        <LibraryFilterPanel
          filters={filters}
          hasAdvancedFilters={hasAdvancedFilters}
          hasActiveFilters={hasActiveFilters}
          timeSignatures={timeSignatures}
          tags={availableTags}
          tagTypesByName={tagTypesByName}
          onChange={setFilters}
          onReset={resetFilters}
        />
      )}
      {error && <div role="alert">{error}</div>}
      <div className="library-workspace__content">
        <div
          ref={listRef}
          className="library-track-list"
          role="region"
          aria-label="Треки библиотеки"
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        >
          {hasTracks && (
            <div className="library-workspace__columns" aria-hidden="true">
              <span />
              <span>BPM</span>
              <span title="Тактов в минуту">TPM</span>
              <span>Размер</span>
              <span>Трек</span>
              <span>Танец</span>
              <span>Теги</span>
              <span>Длительность</span>
            </div>
          )}
          {!ready && (
            <div className="library-workspace__empty" role="status">
              <p>Откройте папку библиотеки, чтобы начать работу.</p>
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void openCatalog()}
              >
                Открыть библиотеку…
              </Button>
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
                onAssignTag={workflowLocked ? undefined : (tag) => assignTag(track.id, tag)}
                onCreateTag={
                  workflowLocked ? undefined : (tag, type) => createTag(track.id, tag, type)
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
          {ready && hasTracks && filteredTracks.length === 0 && (
            <div className="library-workspace__empty" role="status">
              {hasActiveFilters ? (
                <>
                  <p>Совпадений нет</p>
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Сбросить фильтры
                  </Button>
                </>
              ) : (
                <p>Библиотека пуста</p>
              )}
            </div>
          )}
          {ready && !hasTracks && (
            <div className="library-workspace__empty" role="status">
              <p>Библиотека пуста</p>
              <div className="library-workspace__empty-actions">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={workflowLocked}
                  onClick={() => openLibraryWorkflow('scan', workspaceId)}
                >
                  Пересканировать
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={workflowLocked}
                  onClick={() => openLibraryWorkflow('import-folder', workspaceId)}
                >
                  Импортировать папку
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
