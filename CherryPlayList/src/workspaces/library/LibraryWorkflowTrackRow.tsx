import { IconButton } from '@cherryplay/components';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Chip } from '@shared/components';
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { LibraryTrack } from './libraryData';
import { LibraryTagOverflow } from './LibraryTagOverflow';
import { LibraryTagPicker } from './LibraryTagPicker';
import { LibraryTrackRow } from './LibraryTrackRow';
import type { LibraryWorkflowRowDensity } from './useLibraryWorkflowRowDensity';
import './LibraryWorkflowTrackRow.css';

interface LibraryWorkflowTrackRowProps {
  fileRef: string;
  playablePath?: string;
  tagNames: string[];
  existingTagNames?: readonly string[];
  isActive: boolean;
  isPlaying: boolean;
  isSelected?: boolean;
  onSelect?: () => void;
  onPlay: (track: LibraryTrack) => void;
  onPause: () => void;
  tagTypesByName?: Readonly<Record<string, 'dance' | 'general'>>;
  availableTagNames?: readonly string[];
  onToggleTag?: (tag: string) => void;
  detailsSummary?: React.ReactNode;
  details?: React.ReactNode;
  detailsOpen?: boolean;
  onDetailsOpenChange?: (open: boolean) => void;
  detailsButtonId?: string;
  info?: React.ReactNode;
  density?: LibraryWorkflowRowDensity;
}

interface PopoverPosition {
  top: number;
  left: number;
  maxHeight: number;
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

const createTrack = (
  fileRef: string,
  playablePath: string | undefined,
  tagNames: string[],
): LibraryTrack => {
  const title = fileName(fileRef);
  const extension = title.includes('.') ? title.split('.').pop()?.toUpperCase() : undefined;
  return {
    id: `workflow-${fileRef}`,
    title,
    artist: '',
    audioFileFormats: extension ? [extension] : [],
    audioFilePath: playablePath,
    tags: tagNames,
  };
};

export const LibraryWorkflowTrackRow: React.FC<LibraryWorkflowTrackRowProps> = ({
  fileRef,
  playablePath,
  tagNames,
  existingTagNames = [],
  isActive,
  isPlaying,
  isSelected = false,
  onSelect = () => undefined,
  onPlay,
  onPause,
  tagTypesByName = {},
  availableTagNames,
  onToggleTag,
  detailsSummary,
  details,
  detailsOpen,
  onDetailsOpenChange,
  detailsButtonId,
  info,
  density = 'added',
}) => {
  const track = createTrack(fileRef, playablePath, tagNames);
  const detailsId = useId();
  const infoId = `${detailsId}-info`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [localDetailsOpen, setLocalDetailsOpen] = useState(false);
  const isOpen = detailsOpen ?? localDetailsOpen;
  const setIsOpen = useCallback(
    (next: boolean) => {
      if (onDetailsOpenChange) onDetailsOpenChange(next);
      else setLocalDetailsOpen(next);
    },
    [onDetailsOpenChange],
  );
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const addedByType = {
    dance: tagNames.filter((tag) => tagTypesByName[tag] === 'dance'),
    general: tagNames.filter((tag) => tagTypesByName[tag] !== 'dance'),
  };
  const selectableByType = {
    dance: (availableTagNames ?? []).filter(
      (tag) =>
        !tagNames.some((selected) => selected.toLocaleLowerCase() === tag.toLocaleLowerCase()) &&
        tagTypesByName[tag] === 'dance',
    ),
    general: (availableTagNames ?? []).filter(
      (tag) =>
        !tagNames.some((selected) => selected.toLocaleLowerCase() === tag.toLocaleLowerCase()) &&
        tagTypesByName[tag] !== 'dance',
    ),
  };
  const missingPickerTypes = {
    dance: Boolean(onToggleTag && availableTagNames && selectableByType.dance.length === 0),
    general: Boolean(onToggleTag && availableTagNames && selectableByType.general.length === 0),
  };
  const [visibleCounts, setVisibleCounts] = useState<Record<string, number>>({});
  const rowRef = useRef<HTMLDivElement>(null);
  const tagSignature = JSON.stringify([addedByType, existingTagNames, density, selectableByType]);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const next: Record<string, number> = {};
      for (const key of ['dance', 'general', 'existing']) {
        const column = row.querySelector<HTMLElement>(`[data-workflow-column="${key}"]`);
        const source = row.querySelector<HTMLElement>(`[data-workflow-measure="${key}"]`);
        if (!column || !source) continue;
        const width = column.getBoundingClientRect().width;
        if (width <= 0) continue;
        const chip = source.querySelector<HTMLElement>('.library-tag-chip');
        const label = chip?.querySelector<HTMLElement>('.cp-chip__label');
        if (!chip || !label) continue;
        const tags =
          key === 'existing'
            ? existingTagNames
            : key === 'dance'
              ? addedByType.dance
              : addedByType.general;
        const gap = Number.parseFloat(getComputedStyle(column).columnGap) || 0;
        const picker = column.querySelector<HTMLElement>('.library-tag-picker--row');
        const pickerWidth = picker?.getBoundingClientRect().width ?? 0;
        const overflowWidth = 32 + String(tags.length).length * 6;
        let used = pickerWidth;
        let count = 0;
        for (const [index, tag] of tags.entries()) {
          label.textContent = tag;
          const chipWidth = chip.getBoundingClientRect().width;
          const remaining = index < tags.length - 1;
          const required =
            used +
            chipWidth +
            (count > 0 || pickerWidth > 0 ? gap : 0) +
            (remaining ? overflowWidth + gap : 0);
          if (required > width) break;
          used += chipWidth + (count > 0 || pickerWidth > 0 ? gap : 0);
          count += 1;
        }
        label.textContent = '';
        next[key] = count;
      }
      setVisibleCounts((current) =>
        Object.keys(next).every((key) => current[key] === next[key]) &&
        Object.keys(current).length === Object.keys(next).length
          ? current
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    row.querySelectorAll('[data-workflow-column]').forEach((column) => observer.observe(column));
    return () => observer.disconnect();
  }, [tagSignature, addedByType.dance, addedByType.general, existingTagNames]);

  const addedVisibleCount = {
    dance: visibleCounts.dance ?? addedByType.dance.length,
    general: visibleCounts.general ?? addedByType.general.length,
  };
  const existingVisibleCount = visibleCounts.existing ?? existingTagNames.length;
  const inlineAddedByType = {
    dance: density === 'added' ? [] : addedByType.dance.slice(0, addedVisibleCount.dance),
    general: density === 'added' ? [] : addedByType.general.slice(0, addedVisibleCount.general),
  };
  const inlineExisting =
    density === 'existing' || density === 'added'
      ? []
      : existingTagNames.slice(0, existingVisibleCount);
  const hiddenAddedByType = {
    dance:
      density === 'added' ? addedByType.dance : addedByType.dance.slice(addedVisibleCount.dance),
    general:
      density === 'added'
        ? addedByType.general
        : addedByType.general.slice(addedVisibleCount.general),
  };
  const hiddenExisting =
    density === 'existing' || density === 'added'
      ? existingTagNames
      : existingTagNames.slice(existingVisibleCount);
  const showExistingInPopup =
    density === 'wide' ||
    density === 'existing' ||
    density === 'added' ||
    (isOpen && hiddenExisting.length > 0);
  const showAddedInPopup =
    density === 'wide' ||
    density === 'added' ||
    (isOpen &&
      (hiddenAddedByType.dance.length > 0 ||
        hiddenAddedByType.general.length > 0 ||
        missingPickerTypes.dance ||
        missingPickerTypes.general));
  const showInfoInline = density === 'wide' && Boolean(info);
  const title = track.title;

  const updatePosition = useCallback(() => {
    const trigger = buttonRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const margin = 8;
    const gap = 6;
    const panelBounds = panel.getBoundingClientRect();
    const maxHeight = Math.max(120, window.innerHeight - margin * 2);
    const panelHeight = Math.min(panelBounds.height, maxHeight);
    const below = window.innerHeight - trigger.bottom - margin - gap;
    const top =
      below >= panelHeight || below >= trigger.top - margin
        ? trigger.bottom + gap
        : trigger.top - panelHeight - gap;
    setPosition({
      top: Math.max(margin, Math.min(top, window.innerHeight - panelHeight - margin)),
      left: Math.max(
        margin,
        Math.min(trigger.left, window.innerWidth - panelBounds.width - margin),
      ),
      maxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    panelRef.current?.focus();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.library-tag-picker__panel')) return;
      if (
        target instanceof Node &&
        !buttonRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.target instanceof Element && event.target.closest('.library-tag-picker__panel')) {
          return;
        }
        event.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, setIsOpen, updatePosition]);

  const renderAddedGroup = (
    tagType: 'dance' | 'general',
    tags: string[],
    hiddenTags: string[],
    includePicker: boolean,
    inDetails: boolean,
    forcePicker: boolean,
  ) => {
    const selectableTags = selectableByType[tagType];
    const showPicker = ((includePicker && selectableTags.length > 0) || forcePicker) && onToggleTag;
    if (!tags.length && hiddenTags.length === 0 && !showPicker) return null;
    return (
      <div className="library-workflow-track-row__tag-section" key={tagType}>
        {inDetails && (
          <span className="library-workflow-track-row__tag-label">
            {tagType === 'dance' ? 'Танец' : 'Теги'}
          </span>
        )}
        <div
          className="library-workflow-track-row__chips"
          data-workflow-column={inDetails ? undefined : tagType}
        >
          {tags.map((tag) => (
            <Chip
              key={tag}
              label={tag}
              className="library-tag-chip"
              onRemove={onToggleTag ? () => onToggleTag(tag) : undefined}
              removeLabel={onToggleTag ? `Снять тег «${tag}» с версии` : undefined}
            />
          ))}
          {hiddenTags.length > 0 && (
            <LibraryTagOverflow
              tags={hiddenTags}
              ariaLabel={`Показать ещё ${hiddenTags.length} скрытых добавляемых тегов`}
              tagTypesByName={tagTypesByName}
              onToggle={onToggleTag}
            />
          )}
          {showPicker && (
            <LibraryTagPicker
              label="+"
              ariaLabel={tagType === 'dance' ? 'Добавить танец к треку' : 'Добавить тег к треку'}
              className="library-tag-picker--row"
              panelClassName="library-workflow-tag-picker-panel"
              tags={selectableTags}
              selectedTags={[]}
              tagTypesByName={tagTypesByName}
              tagTypeScope={tagType}
              defaultTagType={tagType}
              allTags={availableTagNames}
              onToggle={onToggleTag}
            />
          )}
        </div>
      </div>
    );
  };

  const renderAddedTags = (
    namesByType: { dance: string[]; general: string[] },
    hiddenByType: { dance: string[]; general: string[] },
    inDetails = false,
    includePicker = false,
    forcePickerTypes = { dance: false, general: false },
  ) => {
    if (
      !namesByType.dance.length &&
      !namesByType.general.length &&
      !hiddenByType.dance.length &&
      !hiddenByType.general.length &&
      (!availableTagNames?.length || !onToggleTag) &&
      !forcePickerTypes.dance &&
      !forcePickerTypes.general
    )
      return null;
    return (
      <div
        className="library-workflow-track-row__tag-group library-workflow-track-row__tag-group--added"
        role="group"
        aria-label="Добавляемые теги"
      >
        {inDetails && (
          <strong className="library-workflow-track-row__section-title">Добавляемые теги</strong>
        )}
        {!inDetails && (
          <strong className="library-workflow-track-row__inline-label">Добавляемые</strong>
        )}
        {renderAddedGroup(
          'dance',
          namesByType.dance,
          hiddenByType.dance,
          includePicker,
          inDetails,
          forcePickerTypes.dance,
        )}
        {renderAddedGroup(
          'general',
          namesByType.general,
          hiddenByType.general,
          includePicker,
          inDetails,
          forcePickerTypes.general,
        )}
      </div>
    );
  };

  const renderExistingTags = (
    names: readonly string[],
    hiddenTags: readonly string[],
    inDetails = false,
  ) => {
    if (names.length === 0 && hiddenTags.length === 0) return null;
    return (
      <div
        className="library-workflow-track-row__tag-group library-workflow-track-row__tag-group--existing"
        data-tag-group="existing"
        role="group"
        aria-label="Существующие теги"
      >
        {inDetails && (
          <strong className="library-workflow-track-row__section-title">Существующие теги</strong>
        )}
        {!inDetails && (
          <strong className="library-workflow-track-row__inline-label">Существующие</strong>
        )}
        <div
          className="library-workflow-track-row__chips"
          data-workflow-column={inDetails ? undefined : 'existing'}
        >
          {names
            .filter((tag) => tagTypesByName[tag] === 'dance')
            .map((tag) => (
              <Chip key={tag} label={tag} className="library-tag-chip" />
            ))}
          {names
            .filter((tag) => tagTypesByName[tag] !== 'dance')
            .map((tag) => (
              <Chip key={tag} label={tag} className="library-tag-chip" />
            ))}
          {hiddenTags.length > 0 && (
            <LibraryTagOverflow
              tags={hiddenTags}
              ariaLabel={`Показать ещё ${hiddenTags.length} скрытых сохранённых тегов`}
              tagTypesByName={tagTypesByName}
            />
          )}
        </div>
      </div>
    );
  };

  const inlineAddedTags =
    density !== 'added' ? renderAddedTags(inlineAddedByType, hiddenAddedByType, false, true) : null;
  const inlineExistingTags =
    density !== 'existing' && density !== 'added'
      ? renderExistingTags(inlineExisting, hiddenExisting)
      : null;
  const rowContent =
    inlineAddedTags || inlineExistingTags || showInfoInline ? (
      <div className="library-workflow-track-row__inline">
        {inlineAddedTags}
        {inlineExistingTags}
        {showInfoInline && <span className="library-workflow-track-row__info">{info}</span>}
      </div>
    ) : null;
  const rowActions = (
    <IconButton
      ref={buttonRef}
      id={detailsButtonId}
      className="library-workflow-track-row__details-button list-row-action"
      variant="ghost"
      size="sm"
      borderless
      icon={<InfoOutlinedIcon fontSize="inherit" />}
      aria-label={`Подробнее о треке «${title}»`}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls={detailsId}
      title={`Подробнее о треке «${title}»`}
      aria-describedby={info ? infoId : undefined}
      onClick={(event) => {
        event.stopPropagation();
        setIsOpen(!isOpen);
      }}
    />
  );

  return (
    <div
      ref={rowRef}
      className={`library-workflow-track-row library-workflow-track-row--${density}`}
      style={{ containerName: 'library', containerType: 'inline-size' }}
    >
      <div className="library-workflow-track-row__measurements" aria-hidden="true" inert>
        {(['dance', 'general', 'existing'] as const).map((key) => (
          <div data-workflow-measure={key} key={key}>
            <Chip
              label=""
              className="library-tag-chip"
              onRemove={key !== 'existing' && onToggleTag ? () => undefined : undefined}
              removeLabel={key !== 'existing' && onToggleTag ? 'Измерение' : undefined}
            />
          </div>
        ))}
      </div>
      <LibraryTrackRow
        track={track}
        isSelected={isSelected}
        isActive={isActive}
        isPlaying={isPlaying}
        onSelect={onSelect}
        tagTypesByName={tagTypesByName}
        onPlay={onPlay}
        onPause={onPause}
        allowProjectDrag={false}
        workflowPreview
        tooltipTitle={playablePath ?? fileRef}
        workflowContent={rowContent}
        workflowActions={rowActions}
      />
      {info && (
        <span id={infoId} className="visually-hidden">
          {info}
        </span>
      )}
      {isOpen &&
        createPortal(
          <div
            ref={panelRef}
            id={detailsId}
            className="library-workflow-track-row__popover"
            role="dialog"
            aria-label={`Сведения о треке «${title}»`}
            tabIndex={-1}
            style={{
              top: position?.top ?? 8,
              left: position?.left ?? 8,
              maxHeight: position?.maxHeight ?? 300,
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {detailsSummary && (
              <p className="library-workflow-track-row__popover-info">{detailsSummary}</p>
            )}
            {info && !showInfoInline && (
              <p className="library-workflow-track-row__popover-info">{info}</p>
            )}
            {showExistingInPopup &&
              renderExistingTags(
                density === 'wide' || density === 'existing' || density === 'added'
                  ? existingTagNames
                  : hiddenExisting,
                [],
                true,
              )}
            {showAddedInPopup &&
              renderAddedTags(
                density === 'wide' || density === 'added' ? addedByType : hiddenAddedByType,
                { dance: [], general: [] },
                true,
                density === 'added',
                density === 'added' && onToggleTag && availableTagNames !== undefined
                  ? { dance: true, general: true }
                  : missingPickerTypes,
              )}
            <div className="library-workflow-track-row__popover-path">
              {details ?? <code>{fileRef}</code>}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
