import { Button } from '@cherryplay/components';
import { Chip } from '@shared/components';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { getLibraryTagType } from './libraryData';
import type { LibraryTagType } from './libraryData';
import { LibraryTagSet } from './LibraryTagSet';
import type { LibraryTagEditor } from './LibraryTagSet';

interface Props {
  tags: readonly string[];
  hiddenCount?: number;
  ariaLabel: string;
  type?: LibraryTagType;
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  renderTag?: (tag: string) => ReactNode;
  editor?: LibraryTagEditor;
}

export const LibraryTagOverflow = ({
  tags,
  hiddenCount = tags.length,
  ariaLabel,
  type,
  tagTypesByName,
  editor,
  renderTag = (tag) => <Chip label={tag} className="library-tag-chip" />,
}: Props) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number }>();
  const id = useId();

  const close = useCallback(
    (restoreFocus: boolean) => {
      if (restoreFocus) {
        const trigger = triggerRef.current;
        const addButton = trigger
          ?.closest('.library-tag-overflow')
          ?.parentElement?.querySelector<HTMLButtonElement>('.library-tag-set__add');
        (hiddenCount > 0 ? trigger : addButton)?.focus();
      }
      setIsOpen(false);
    },
    [hiddenCount],
  );

  useLayoutEffect(() => {
    if (!panel) return;
    panel.focus();
  }, [panel]);

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    if (!trigger || !panel) return;

    const updatePosition = () => {
      const margin = 8;
      const gap = 4;
      const anchor = trigger.getBoundingClientRect();
      const width = panel.getBoundingClientRect().width;
      const height = Math.min(panel.scrollHeight, 272);
      const below = window.innerHeight - anchor.bottom - gap - margin;
      const above = anchor.top - gap - margin;
      const showAbove = below < height && above > below;
      const maxHeight = Math.max(0, Math.min(showAbove ? above : below, 272));
      setPosition({
        top: showAbove ? anchor.top - gap - Math.min(height, maxHeight) : anchor.bottom + gap,
        left: Math.max(margin, Math.min(anchor.left, window.innerWidth - margin - width)),
        maxHeight,
      });
    };

    updatePosition();
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updatePosition);
    observer?.observe(panel);
    observer?.observe(trigger);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [panel, tags.length]);

  useEffect(() => {
    if (!panel) return;

    const belongsToPopover = (target: EventTarget | null) =>
      target instanceof Node && (panel.contains(target) || triggerRef.current?.contains(target));
    const dismissOutside = (event: Event) => {
      if (!belongsToPopover(event.target)) close(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !belongsToPopover(event.target)) return;
      if (event.target instanceof Element && event.target.closest('.library-tag-set__editor--open'))
        return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    };

    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [close, panel]);

  if (hiddenCount === 0 && !isOpen) return null;

  const label = type === 'dance' ? 'Танцы' : 'Теги';

  return (
    <div className="library-tag-overflow">
      <Button
        ref={triggerRef}
        className="library-tag-overflow__trigger"
        variant="ghost"
        size="sm"
        aria-label={hiddenCount > 0 ? ariaLabel : label}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? id : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen((open) => !open);
        }}
      >
        {hiddenCount > 0 ? '+' + hiddenCount : label}
      </Button>
      {isOpen &&
        createPortal(
          <div
            ref={setPanel}
            id={id}
            className="library-tag-popup library-tag-overflow__panel"
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            style={position}
          >
            {(type ? [type] : (['dance', 'general'] as const)).map((groupType) => {
              const names = type
                ? tags
                : tags.filter((tag) => getLibraryTagType(tag, tagTypesByName) === groupType);
              return (
                (names.length > 0 || editor) && (
                  <LibraryTagSet
                    key={groupType}
                    type={groupType}
                    tags={names}
                    className="library-tag-set--wrapped"
                    renderTag={renderTag}
                    editor={editor ? { ...editor, dropdownContainer: panel } : undefined}
                  />
                )
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
};
