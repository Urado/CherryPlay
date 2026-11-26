import { Button, FormInput, FormSelect, IconButton } from '@cherryplay/components';
import AddIcon from '@mui/icons-material/Add';
import { Chip } from '@shared/components';
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { getLibraryTagType } from './libraryData';
import type { LibraryTagType } from './libraryData';

interface LibraryTagPickerProps {
  label: string;
  ariaLabel?: string;
  tags: readonly string[];
  selectedTags: readonly string[];
  tagTypesByName?: Readonly<Record<string, LibraryTagType>>;
  tagTypeScope?: LibraryTagType;
  defaultTagType?: LibraryTagType;
  allTags?: readonly string[];
  onToggle?: (tag: string) => void;
  onCreateTag?: (tag: string, tagType: LibraryTagType) => void;
  emptyLabel?: string;
  readOnlyTags?: boolean;
  showSelectionSummary?: boolean;
  sharedTags?: readonly string[];
  portalContainer?: Element | null;
  className?: string;
  panelClassName?: string;
}

interface PopoverPosition {
  top: number;
  left: number;
  maxHeight: number;
}

export const LibraryTagPicker: React.FC<LibraryTagPickerProps> = ({
  label,
  ariaLabel,
  tags,
  selectedTags,
  tagTypesByName = {},
  tagTypeScope,
  defaultTagType = 'general',
  allTags = tags,
  onToggle,
  onCreateTag,
  emptyLabel = 'Все',
  readOnlyTags = false,
  showSelectionSummary = true,
  sharedTags = [],
  portalContainer,
  className,
  panelClassName,
}) => {
  const [query, setQuery] = useState('');
  const [newTagType, setNewTagType] = useState<LibraryTagType>(defaultTagType);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const trimmedQuery = query.trim();
  const isIconTrigger = label === '+';
  const canCreateTag =
    onCreateTag !== undefined &&
    trimmedQuery.length > 0 &&
    !allTags.some((tag) => tag.toLocaleLowerCase() === trimmedQuery.toLocaleLowerCase());
  const visibleTags = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return tags.filter(
      (tag) =>
        tag.toLocaleLowerCase().includes(normalizedQuery) &&
        (tagTypeScope === undefined || getLibraryTagType(tag, tagTypesByName) === tagTypeScope),
    );
  }, [query, tagTypeScope, tagTypesByName, tags]);
  const danceTags = visibleTags.filter((tag) => getLibraryTagType(tag, tagTypesByName) === 'dance');
  const generalTags = visibleTags.filter(
    (tag) => getLibraryTagType(tag, tagTypesByName) === 'general',
  );
  const classNames = ['library-tag-picker', className].filter(Boolean).join(' ');

  const closePicker = useCallback((restoreFocus: boolean) => {
    setIsOpen(false);
    setPosition(null);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }

    const triggerBounds = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!triggerBounds || !panel) {
      return;
    }
    const containerBounds = portalContainer?.getBoundingClientRect();

    const margin = 8;
    const gap = 4;
    const maxHeight = Math.min(300, window.innerHeight - margin * 2);
    const panelBounds = panel.getBoundingClientRect();
    const panelHeight = Math.min(panelBounds.height, maxHeight);
    const spaceBelow = window.innerHeight - triggerBounds.bottom - margin - gap;
    const top =
      spaceBelow >= panelHeight || spaceBelow >= triggerBounds.top - margin
        ? triggerBounds.bottom + gap
        : triggerBounds.top - panelHeight - gap;
    const left = Math.max(
      margin,
      Math.min(triggerBounds.left, window.innerWidth - panelBounds.width - margin),
    );

    setPosition({
      top: Math.max(margin, top) - (containerBounds?.top ?? 0) + (portalContainer?.scrollTop ?? 0),
      left: left - (containerBounds?.left ?? 0) + (portalContainer?.scrollLeft ?? 0),
      maxHeight,
    });
    const searchInput = panel.querySelector<HTMLInputElement>('input[type="search"]');
    if (searchInput) {
      searchInput.focus();
    } else if (readOnlyTags) {
      panel.focus();
    }
  }, [canCreateTag, isOpen, portalContainer, readOnlyTags, visibleTags.length]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const updatePosition = () => {
      const triggerBounds = triggerRef.current?.getBoundingClientRect();
      const panel = panelRef.current;
      if (!triggerBounds || !panel) {
        return;
      }
      const containerBounds = portalContainer?.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const maxHeight = Math.min(300, window.innerHeight - margin * 2);
      const panelWidth = panel.getBoundingClientRect().width;
      const panelHeight = Math.min(panel.getBoundingClientRect().height, maxHeight);
      const spaceBelow = window.innerHeight - triggerBounds.bottom - margin - gap;
      const top =
        spaceBelow >= panelHeight || spaceBelow >= triggerBounds.top - margin
          ? triggerBounds.bottom + gap
          : triggerBounds.top - panelHeight - gap;

      setPosition({
        top:
          Math.max(margin, top) - (containerBounds?.top ?? 0) + (portalContainer?.scrollTop ?? 0),
        left:
          Math.max(margin, Math.min(triggerBounds.left, window.innerWidth - panelWidth - margin)) -
          (containerBounds?.left ?? 0) +
          (portalContainer?.scrollLeft ?? 0),
        maxHeight,
      });
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        closePicker(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePicker(true);
      }
    };

    updatePosition();
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [closePicker, isOpen, portalContainer]);

  const handleCreateTag = () => {
    onCreateTag?.(trimmedQuery, newTagType);
    setQuery('');
    setNewTagType(defaultTagType);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setNewTagType(defaultTagType);
      setIsOpen(true);
    }
  };

  return (
    <div className={classNames}>
      {isIconTrigger ? (
        <IconButton
          ref={triggerRef}
          className="library-tag-picker__trigger library-tag-picker__trigger--icon"
          icon={<AddIcon fontSize="inherit" />}
          aria-label={ariaLabel ?? 'Добавить тег'}
          title={ariaLabel ?? 'Добавить тег'}
          aria-expanded={isOpen}
          aria-controls={searchId}
          variant="ghost"
          size="sm"
          borderless
          onClick={(event) => {
            event.stopPropagation();
            if (!isOpen) {
              setNewTagType(defaultTagType);
            }
            setIsOpen(!isOpen);
          }}
          onKeyDown={handleTriggerKeyDown}
        />
      ) : (
        <Button
          ref={triggerRef}
          className="library-tag-picker__trigger"
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          aria-controls={searchId}
          variant={readOnlyTags ? 'ghost' : 'secondary'}
          borderless={readOnlyTags}
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            if (!isOpen) {
              setNewTagType(defaultTagType);
            }
            setIsOpen(!isOpen);
          }}
          onKeyDown={handleTriggerKeyDown}
        >
          <span>{label}</span>
          {!readOnlyTags && showSelectionSummary && (
            <>
              <span className="library-tag-picker__count">
                {selectedTags.length > 0 ? selectedTags.length : emptyLabel}
              </span>
              <span className="library-tag-picker__chevron" aria-hidden="true">
                ⌄
              </span>
            </>
          )}
        </Button>
      )}
      {isOpen &&
        createPortal(
          <div
            ref={panelRef}
            id={searchId}
            className={[
              'library-tag-picker__panel',
              portalContainer ? 'library-tag-picker__panel--contained' : '',
              panelClassName,
            ]
              .filter(Boolean)
              .join(' ')}
            role={readOnlyTags ? 'group' : undefined}
            aria-label={readOnlyTags ? ariaLabel : undefined}
            tabIndex={readOnlyTags ? -1 : undefined}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') {
                event.stopPropagation();
              }
            }}
            style={{
              top: position?.top ?? 8,
              left: position?.left ?? 8,
              maxHeight: position?.maxHeight ?? 300,
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {!readOnlyTags && (
              <div className="library-tag-picker__search">
                <FormInput
                  id={searchId + '-input'}
                  className="library-tag-picker__search-input"
                  label="Поиск тегов"
                  type="search"
                  placeholder="Найти тег…"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                />
              </div>
            )}
            {onCreateTag !== undefined && !readOnlyTags && (
              <div className="library-tag-picker__create-controls">
                <FormSelect
                  id={searchId + '-new-tag-type'}
                  className="library-tag-picker__type-select"
                  label="Тип нового тега"
                  value={newTagType}
                  onChange={(event) => {
                    setNewTagType(event.currentTarget.value === 'dance' ? 'dance' : 'general');
                  }}
                >
                  <option value="general">Обычный</option>
                  <option value="dance">Танец</option>
                </FormSelect>
                {canCreateTag && (
                  <Button
                    className="library-tag-picker__create"
                    variant="secondary"
                    size="sm"
                    onClick={handleCreateTag}
                  >
                    Добавить «{trimmedQuery}»
                  </Button>
                )}
              </div>
            )}
            <div className="library-tag-picker__options">
              {visibleTags.length > 0 ? (
                [
                  { label: 'Танец', tags: danceTags },
                  { label: 'Обычный', tags: generalTags },
                ].map(({ label, tags: categoryTags }) => (
                  <div className="library-tag-picker__category" key={label}>
                    <h3 className="library-tag-picker__category-title">{label}</h3>
                    <div
                      className="library-tag-picker__category-options"
                      role="group"
                      aria-label={label}
                    >
                      {categoryTags.map((tag) =>
                        readOnlyTags ? (
                          <span className="library-tag-picker__display-tag" key={tag}>
                            {sharedTags.includes(tag) && (
                              <span className="visually-hidden">Общий тег</span>
                            )}
                            {sharedTags.includes(tag) && onToggle ? (
                              <Chip
                                label={tag}
                                className="library-tag-chip"
                                onRemove={() => {
                                  const addButton = triggerRef.current
                                    ?.closest('.library-track-row__tag-column')
                                    ?.querySelector<HTMLButtonElement>(
                                      '.library-tag-picker--row button',
                                    );
                                  onToggle(tag);
                                  if (addButton) {
                                    if (typeof window.requestAnimationFrame === 'function') {
                                      window.requestAnimationFrame(() => addButton.focus());
                                    } else {
                                      addButton.focus();
                                    }
                                  }
                                }}
                                removeLabel={'Снять тег «' + tag + '» с группы'}
                              />
                            ) : (
                              tag
                            )}
                          </span>
                        ) : (
                          <label className="library-tag-picker__option" key={tag}>
                            <input
                              type="checkbox"
                              checked={selectedTags.includes(tag)}
                              onChange={() => onToggle?.(tag)}
                            />
                            <span>{tag}</span>
                          </label>
                        ),
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="library-tag-picker__empty" role="status">
                  Теги не найдены
                </p>
              )}
            </div>
          </div>,
          portalContainer ?? document.body,
        )}
    </div>
  );
};
