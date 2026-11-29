import { Button, FormInput, IconButton } from '@cherryplay/components';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';

import { getLibraryTagType } from './libraryData';
import type { LibraryTagType } from './libraryData';
import './LibraryTagSet.css';

type TagAction = (tag: string) => void | Promise<void>;

export interface LibraryTagEditor {
  label: string;
  availableTags: readonly string[];
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  onAdd: TagAction;
  onCreate?: (tag: string, type: LibraryTagType) => void | Promise<void>;
  excludedTags?: readonly string[];
  suggestionMode?: 'prefix' | 'browse';
  dropdownClassName?: string;
  dropdownContainer?: HTMLElement | null;
}

interface LibraryTagSetProps {
  type: LibraryTagType;
  tags: readonly string[];
  visibleCount?: number;
  className: string;
  renderTag: (tag: string) => ReactNode;
  renderOverflow?: (tags: readonly string[]) => ReactNode;
  editor?: LibraryTagEditor;
}

interface LibraryTagEntryProps {
  id: string;
  type: LibraryTagType;
  tags: readonly string[];
  editor: LibraryTagEditor;
  anchorRef: RefObject<HTMLDivElement | null>;
  onClose: (restoreFocus: boolean) => void;
}

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const LibraryTagEntry = ({ id, type, tags, editor, anchorRef, onClose }: LibraryTagEntryProps) => {
  const fieldRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLUListElement>(null);
  const submitting = useRef(false);
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>();
  const [pending, setPending] = useState(false);
  const [position, setPosition] = useState<DropdownPosition>();
  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLocaleLowerCase();
  const excluded = new Set(
    [...tags, ...(editor.excludedTags ?? [])].map((tag) => tag.toLocaleLowerCase()),
  );
  const availableOfType = editor.availableTags.filter(
    (tag) =>
      getLibraryTagType(tag, editor.tagTypesByName) === type &&
      !excluded.has(tag.toLocaleLowerCase()),
  );
  const browse = editor.suggestionMode === 'browse';
  const suggestions =
    normalizedQuery || browse
      ? availableOfType.filter((tag) => {
          const name = tag.toLocaleLowerCase();
          return browse ? name.includes(normalizedQuery) : name.startsWith(normalizedQuery);
        })
      : [];
  const canCreate =
    editor.onCreate &&
    normalizedQuery &&
    !excluded.has(normalizedQuery) &&
    !editor.availableTags.some((tag) => tag.toLocaleLowerCase() === normalizedQuery);
  const listId = id + '-suggestions';
  const activeIndex = activeTag === undefined ? -1 : suggestions.indexOf(activeTag);
  const hasSuggestions = suggestions.length > 0;
  const showEmpty =
    !editor.onCreate && !hasSuggestions && (normalizedQuery !== '' || availableOfType.length === 0);
  const showDropdown = hasSuggestions || showEmpty;

  useLayoutEffect(() => {
    fieldRef.current?.querySelector('input')?.focus();
  }, []);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field || !showDropdown) return;

    const updatePosition = () => {
      const bounds = field.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const width = Math.min(Math.max(160, bounds.width), window.innerWidth - margin * 2);
      const above = bounds.top - gap - margin;
      const below = window.innerHeight - bounds.bottom - gap - margin;
      const naturalHeight = Math.min(dropdownRef.current?.scrollHeight || 192, 192);
      const opensAbove = below < naturalHeight && above > below;
      const maxHeight = Math.max(0, Math.min(opensAbove ? above : below, 192));
      setPosition({
        top: opensAbove
          ? bounds.top - gap - Math.min(naturalHeight, maxHeight)
          : bounds.bottom + gap,
        left: Math.max(margin, Math.min(bounds.left, window.innerWidth - margin - width)),
        width,
        maxHeight,
      });
    };

    updatePosition();
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updatePosition);
    observer?.observe(field);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [showDropdown, suggestions.length, tags.length]);

  useLayoutEffect(() => {
    if (activeIndex >= 0) {
      optionsRef.current?.children.item(activeIndex)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeIndex]);

  useEffect(() => {
    const dismissOutside = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !anchorRef.current?.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        onClose(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        event.target instanceof Node &&
        anchorRef.current?.contains(event.target)
      ) {
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      }
    };
    const field = fieldRef.current;
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? undefined
        : new IntersectionObserver(([entry]) => {
            if (entry && !entry.isIntersecting) onClose(false);
          });
    if (field) observer?.observe(field);
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [anchorRef, onClose]);

  const submit = async (action: TagAction, tag: string) => {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await action(tag);
      setQuery('');
      setActiveTag(undefined);
    } catch {
      // The Library store reports save failures. Keep the input available for retry.
    } finally {
      submitting.current = false;
      setPending(false);
      fieldRef.current?.querySelector('input')?.focus();
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!hasSuggestions) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex =
        activeIndex < 0 && step < 0
          ? suggestions.length - 1
          : (activeIndex + suggestions.length + step) % suggestions.length;
      setActiveTag(suggestions[nextIndex]);
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const tag =
        suggestions[activeIndex] ??
        suggestions.find((suggestion) => suggestion.toLocaleLowerCase() === normalizedQuery);
      if (tag !== undefined) {
        void submit(editor.onAdd, tag);
      }
    }
  };

  return (
    <div className="library-tag-set__field" ref={fieldRef} id={id}>
      <FormInput
        id={id + '-input'}
        className="library-tag-set__input"
        label="Поиск тегов"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={hasSuggestions}
        aria-controls={hasSuggestions ? listId : undefined}
        aria-activedescendant={activeIndex >= 0 ? listId + '-' + activeIndex : undefined}
        autoComplete="off"
        placeholder={type === 'dance' ? 'Танец…' : 'Тег…'}
        readOnly={pending}
        value={query}
        onKeyDown={handleKeyDown}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          setActiveTag(undefined);
        }}
      />
      {canCreate && (
        <IconButton
          className="library-tag-set__confirm"
          variant="ghost"
          size="sm"
          borderless
          icon={<CheckIcon fontSize="inherit" />}
          aria-label={`Добавить «${trimmedQuery}»`}
          title={`Добавить «${trimmedQuery}»`}
          disabled={pending}
          onClick={(event) => {
            event.stopPropagation();
            const create = editor.onCreate;
            if (create) void submit((tag) => create(tag, type), trimmedQuery);
          }}
        />
      )}
      {showDropdown &&
        createPortal(
          <div
            ref={dropdownRef}
            className={[
              'library-tag-popup',
              'library-tag-set__suggestions',
              editor.dropdownClassName,
            ]
              .filter(Boolean)
              .join(' ')}
            style={position}
          >
            {hasSuggestions ? (
              <ul ref={optionsRef} id={listId} role="listbox" aria-label="Подходящие теги">
                {suggestions.map((tag, index) => (
                  <li key={tag} role="presentation">
                    <Button
                      id={listId + '-' + index}
                      role="option"
                      aria-selected={index === activeIndex}
                      tabIndex={-1}
                      variant="ghost"
                      size="sm"
                      borderless
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={(event) => {
                        event.stopPropagation();
                        void submit(editor.onAdd, tag);
                      }}
                    >
                      {tag}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="library-tag-set__empty" role="status">
                Теги не найдены
              </p>
            )}
          </div>,
          editor.dropdownContainer ?? document.body,
        )}
    </div>
  );
};

const LibraryTagAdd = ({
  type,
  tags,
  editor,
}: Pick<LibraryTagEntryProps, 'type' | 'tags' | 'editor'>) => {
  const [isOpen, setIsOpen] = useState(false);
  const entryId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setIsOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  return (
    <div
      ref={anchorRef}
      className={`library-tag-set__editor${isOpen ? ' library-tag-set__editor--open' : ''}`}
    >
      {isOpen && (
        <LibraryTagEntry
          id={entryId}
          type={type}
          tags={tags}
          editor={editor}
          anchorRef={anchorRef}
          onClose={close}
        />
      )}
      <IconButton
        ref={triggerRef}
        className="library-tag-set__add"
        icon={<AddIcon fontSize="inherit" />}
        aria-label={editor.label}
        title={editor.label}
        aria-expanded={isOpen}
        aria-controls={isOpen ? entryId : undefined}
        variant="ghost"
        size="sm"
        borderless
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen((open) => !open);
        }}
      />
    </div>
  );
};

export const LibraryTagSet = ({
  type,
  tags,
  visibleCount = tags.length,
  className,
  renderTag,
  renderOverflow,
  editor,
}: LibraryTagSetProps) => (
  <div className={className}>
    {tags.slice(0, visibleCount).map((tag) => (
      <Fragment key={tag}>{renderTag(tag)}</Fragment>
    ))}
    {renderOverflow?.(tags.slice(visibleCount))}
    {editor && <LibraryTagAdd type={type} tags={tags} editor={editor} />}
  </div>
);
