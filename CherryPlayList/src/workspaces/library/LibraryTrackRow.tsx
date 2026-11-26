import { Chip, Content, ListRow, PlayButton, Secondary } from '@shared/components';
import { useDragDropStore } from '@shared/stores/dragDropStore';
import { formatDuration } from '@shared/utils/durationUtils';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { getLibraryTagType } from './libraryData';
import type { LibraryTagType, LibraryTrack } from './libraryData';
import { LibraryTagOverflow } from './LibraryTagOverflow';
import { LibraryTagPicker } from './LibraryTagPicker';

const EMPTY_TAG_TYPES: Readonly<Record<string, LibraryTagType>> = Object.freeze({});
const EMPTY_SHARED_TAGS: readonly string[] = Object.freeze([]);

type TagCountMeasurement =
  | { status: 'measured'; count: number }
  | { status: 'unmeasured' }
  | { status: 'clear' };

interface LibraryTrackRowProps {
  track: LibraryTrack;
  visibleTagCount?: number;
  availableTags?: readonly string[];
  tagTypesByName?: Readonly<Record<string, LibraryTagType>>;
  sharedTags?: readonly string[];
  playbackUnavailableReason?: string;
  onToggleTag?: (tag: string) => void;
  onToggleSharedTag?: (tag: string) => void;
  onCreateTag?: (tag: string, tagType: LibraryTagType) => void;
  variant?: 'library' | 'group';
  isSelected: boolean;
  isActive?: boolean;
  isPlaying?: boolean;
  onSelect: (trackId: string) => void;
  onPlay?: (track: LibraryTrack) => void | Promise<void>;
  onPause?: () => void;
  allowProjectDrag?: boolean;
  workflowPreview?: boolean;
  tooltipTitle?: string;
  workflowContent?: React.ReactNode;
  workflowActions?: React.ReactNode;
}

export const LibraryTrackRow: React.FC<LibraryTrackRowProps> = ({
  track,
  visibleTagCount = 2,
  availableTags,
  tagTypesByName = EMPTY_TAG_TYPES,
  sharedTags = EMPTY_SHARED_TAGS,
  playbackUnavailableReason,
  onToggleTag,
  onToggleSharedTag,
  onCreateTag,
  variant = 'library',
  isSelected,
  isActive = false,
  isPlaying = false,
  onSelect,
  onPlay,
  onPause,
  allowProjectDrag = true,
  workflowPreview = false,
  tooltipTitle,
  workflowContent,
  workflowActions,
}) => {
  const clearDragState = useDragDropStore((state) => state.clearDragState);
  const isLibraryRow = variant === 'library';
  const rowTitle = variant === 'group' ? (track.versionLabel ?? track.title) : track.title;
  const secondaryLabel =
    variant === 'group'
      ? track.bpm === undefined
        ? ''
        : track.bpm + ' BPM'
      : track.versionLabel
        ? track.artist + ' · ' + track.versionLabel
        : track.artist;
  const rowTags = useMemo(
    () => [...new Set([...track.tags, ...(isLibraryRow ? sharedTags : [])])],
    [isLibraryRow, sharedTags, track.tags],
  );
  const danceTags = useMemo(
    () => rowTags.filter((tag) => getLibraryTagType(tag, tagTypesByName) === 'dance'),
    [rowTags, tagTypesByName],
  );
  const generalTags = useMemo(
    () => rowTags.filter((tag) => getLibraryTagType(tag, tagTypesByName) === 'general'),
    [rowTags, tagTypesByName],
  );
  const editableTags = useMemo(
    () => availableTags?.filter((tag) => !sharedTags.includes(tag) && !track.tags.includes(tag)),
    [availableTags, sharedTags, track.tags],
  );
  const previewUnavailable = !track.audioFilePath;
  const showTagGroups =
    workflowContent === undefined &&
    (!workflowPreview || rowTags.length > 0 || Boolean(availableTags?.length && onToggleTag));
  const tagColumnRefs = useRef<Record<LibraryTagType, HTMLDivElement | null>>({
    dance: null,
    general: null,
  });
  const [measuredTagCounts, setMeasuredTagCounts] = useState<
    Partial<Record<LibraryTagType, number>>
  >({});

  useLayoutEffect(() => {
    const measureTagCounts = () => {
      const measurements: Record<LibraryTagType, TagCountMeasurement> = {
        dance: { status: 'unmeasured' },
        general: { status: 'unmeasured' },
      };
      const referenceChip = tagColumnRefs.current.dance?.querySelector<HTMLElement>(
        '.library-track-row__tag-measure-source .library-tag-chip',
      );

      for (const [tagType, tags] of [
        ['dance', danceTags],
        ['general', generalTags],
      ] as const) {
        const column = tagColumnRefs.current[tagType];
        if (!column) {
          measurements[tagType] = { status: 'clear' };
          continue;
        }
        const width = column?.getBoundingClientRect().width ?? 0;
        if (width <= 0) {
          continue;
        }
        const tagsContainer = column?.querySelector('.library-track-row__tags');
        const addButton = column?.querySelector<HTMLButtonElement>(
          '.library-tag-picker--row button',
        );
        if (!tagsContainer || !addButton || !referenceChip) {
          measurements[tagType] = { status: 'clear' };
          continue;
        }

        const label = referenceChip.querySelector<HTMLElement>('.cp-chip__label');
        if (!label) {
          measurements[tagType] = { status: 'clear' };
          continue;
        }

        const chipWidths: number[] = [];
        try {
          for (const tag of tags) {
            label.textContent = tag;
            chipWidths.push(referenceChip.getBoundingClientRect().width);
          }
        } finally {
          label.textContent = '';
        }
        const addWidth = addButton.getBoundingClientRect().width;
        const overflowButton = column.querySelector<HTMLButtonElement>(
          '.library-tag-picker--overflow button',
        );
        const digitCount = String(tags.length).length;
        const overflowWidth = Math.max(
          overflowButton?.getBoundingClientRect().width ?? 0,
          26 + digitCount * 6,
        );
        const gap = Number.parseFloat(window.getComputedStyle(tagsContainer).columnGap) || 0;
        let usedChipWidth = 0;
        let bestCount = 0;

        for (let count = 0; count <= tags.length; count += 1) {
          const chipWidth = chipWidths[count - 1];
          if (count > 0 && chipWidth !== undefined) {
            usedChipWidth += chipWidth;
          }

          const needsOverflow = count < tags.length;
          const itemCount = count + 1 + (needsOverflow ? 1 : 0);
          const requiredWidth =
            usedChipWidth +
            addWidth +
            (needsOverflow ? overflowWidth : 0) +
            Math.max(0, itemCount - 1) * gap;
          if (requiredWidth <= width) {
            bestCount = count;
          }
        }

        measurements[tagType] = { status: 'measured', count: bestCount };
      }

      setMeasuredTagCounts((current) => {
        const next = { ...current };
        for (const tagType of ['dance', 'general'] as const) {
          const measurement = measurements[tagType];
          if (measurement.status === 'measured') next[tagType] = measurement.count;
          if (measurement.status === 'clear') delete next[tagType];
        }
        return current.dance === next.dance && current.general === next.general ? current : next;
      });
    };

    measureTagCounts();
    const columns = Object.values(tagColumnRefs.current).filter(
      (column): column is HTMLDivElement => column !== null,
    );
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(measureTagCounts);
    columns.forEach((column) => observer.observe(column));
    return () => observer.disconnect();
  }, [danceTags, generalTags, visibleTagCount]);

  const renderTagGroup = (tags: readonly string[], tagType: LibraryTagType, label: string) => {
    const visibleCount = measuredTagCounts[tagType] ?? visibleTagCount;
    const visibleTags = tags.slice(0, visibleCount);
    const hiddenTags = tags.slice(visibleCount);

    return (
      <div
        className="library-track-row__tag-column"
        role="group"
        aria-label={label}
        ref={(column) => {
          tagColumnRefs.current[tagType] = column;
        }}
      >
        {!isLibraryRow && <span className="library-track-row__tag-label">{label}</span>}
        {tagType === 'dance' && (
          <div className="library-track-row__tag-measure-source" aria-hidden="true" inert>
            <Chip
              label=""
              className="library-tag-chip"
              onRemove={() => undefined}
              removeLabel="Измерение"
            />
          </div>
        )}
        <div className="library-track-row__tags">
          {visibleTags.map((tag) => {
            const isSharedTag = sharedTags.includes(tag);
            return (
              <span className="library-track-row__tag-item" key={tag}>
                {isSharedTag && <span className="visually-hidden">Общий тег</span>}
                <Chip
                  label={tag}
                  className="library-tag-chip"
                  onRemove={
                    isSharedTag && onToggleSharedTag
                      ? () => onToggleSharedTag(tag)
                      : onToggleTag
                        ? () => onToggleTag(tag)
                        : undefined
                  }
                  removeLabel={
                    isSharedTag && onToggleSharedTag
                      ? `Снять тег «${tag}» с группы`
                      : onToggleTag
                        ? `Снять тег «${tag}» с версии`
                        : undefined
                  }
                />
              </span>
            );
          })}
          {hiddenTags.length > 0 && (
            <LibraryTagOverflow
              ariaLabel={'Ещё ' + hiddenTags.length + ' тегов'}
              tags={hiddenTags}
              tagTypesByName={tagTypesByName}
              sharedTags={sharedTags}
              onToggle={(tag) =>
                isLibraryRow && sharedTags.includes(tag) && onToggleSharedTag
                  ? onToggleSharedTag(tag)
                  : onToggleTag?.(tag)
              }
            />
          )}
          {availableTags && onToggleTag && (
            <LibraryTagPicker
              label="+"
              ariaLabel={
                tagType === 'dance'
                  ? isLibraryRow
                    ? 'Добавить танец к треку'
                    : 'Добавить танец к версии'
                  : isLibraryRow
                    ? 'Добавить тег к треку'
                    : 'Добавить тег к версии'
              }
              className="library-tag-picker--row"
              tags={editableTags ?? []}
              selectedTags={[]}
              tagTypesByName={tagTypesByName}
              tagTypeScope={tagType}
              defaultTagType={tagType}
              allTags={availableTags}
              onToggle={onToggleTag}
              onCreateTag={onCreateTag}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <ListRow
      id={track.id}
      baseClassName="list-row"
      className={
        'library-track-row library-track-row--' +
        variant +
        (workflowPreview ? ' library-track-row--workflow' : '')
      }
      isSelected={isSelected}
      isActive={isActive}
      isPlaying={isPlaying}
      draggable={allowProjectDrag && Boolean(track.audioFilePath)}
      onDragStart={(event) => {
        if (!allowProjectDrag || !track.audioFilePath) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(
          'application/json',
          JSON.stringify({ type: 'fileBrowser', paths: [track.audioFilePath], directories: [] }),
        );
      }}
      onDragEnd={clearDragState}
      onClick={(event) => {
        if (
          workflowPreview &&
          event.target instanceof Element &&
          event.target.closest('[role="dialog"], .library-tag-picker__panel')
        ) {
          return;
        }
        onSelect(track.id);
      }}
    >
      <PlayButton
        disabled={previewUnavailable}
        disabledTitle={previewUnavailable ? 'Аудиофайл не подключён к записи' : undefined}
        ariaLabel={
          previewUnavailable
            ? 'Предпрослушивание недоступно'
            : isPlaying
              ? 'Пауза'
              : 'Предпрослушать'
        }
        onPlay={() => {
          void onPlay?.(track);
        }}
        onPause={onPause}
      />
      {isLibraryRow && (
        <span
          className="library-track-row__bpm"
          title={track.bpm === undefined ? 'Темп неизвестен' : 'Темп: ' + track.bpm + ' BPM'}
        >
          {track.bpm ?? '—'}
        </span>
      )}
      {isLibraryRow && (
        <span
          className="library-track-row__time-signature"
          title={track.timeSignature ? 'Размер: ' + track.timeSignature : 'Размер неизвестен'}
        >
          {track.timeSignature ?? '—'}
        </span>
      )}
      <Content className="library-track-row__content" title={tooltipTitle ?? rowTitle}>
        <span className="library-track-row__title">{rowTitle}</span>
        <span className="library-track-row__artist">{secondaryLabel}</span>
      </Content>
      {workflowContent}
      {showTagGroups && (
        <div
          className="library-track-row__tag-groups"
          role="group"
          aria-label="Теги версии"
          title={rowTags.join(', ')}
        >
          {renderTagGroup(danceTags, 'dance', 'Танец')}
          {renderTagGroup(generalTags, 'general', 'Теги')}
        </div>
      )}
      {playbackUnavailableReason && previewUnavailable && (
        <span className="library-track-row__preview-unavailable" role="status">
          {playbackUnavailableReason}
        </span>
      )}
      <Secondary className="library-track-row__duration">
        {track.durationSeconds === undefined ? '—' : formatDuration(track.durationSeconds)}
      </Secondary>
      {workflowActions}
    </ListRow>
  );
};
