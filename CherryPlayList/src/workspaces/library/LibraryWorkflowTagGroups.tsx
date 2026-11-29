import { Chip } from '@shared/components';
import { useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';

import { getLibraryTagType } from './libraryData';
import type { LibraryTagType } from './libraryData';
import { LibraryTagSet } from './LibraryTagSet';
import './LibraryWorkflowTagGroups.css';

interface Props {
  tags: readonly string[];
  availableTagNames: readonly string[];
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  getToggleState: (tag: string) => { checked: boolean; disabled?: boolean };
  onToggle: (tag: string, included: boolean) => void;
  onAdd: (tag: string) => void;
  onCreate: (tag: string, type: LibraryTagType) => void;
  canChangeType: (tag: string) => boolean;
  onMoveToDances: (tag: string) => void;
  bulkAction?: ReactNode;
  showTitle?: boolean;
  ariaLabel?: string;
}

const tagDragType = 'application/x-cherryplay-import-tag';

export const LibraryWorkflowTagGroups = ({
  tags,
  availableTagNames,
  tagTypesByName,
  getToggleState,
  onToggle,
  onAdd,
  onCreate,
  canChangeType,
  onMoveToDances,
  bulkAction,
  showTitle = false,
  ariaLabel = 'Теги',
}: Props) => {
  const danceTagsRef = useRef<HTMLDivElement>(null);
  const draggedTag = useRef<string | null>(null);
  const [dragOverDances, setDragOverDances] = useState(false);
  const canMove = (tag: string) =>
    tags.includes(tag) &&
    getLibraryTagType(tag, tagTypesByName) === 'general' &&
    canChangeType(tag);
  const moveToDances = (tag: string) => {
    if (canMove(tag)) onMoveToDances(tag);
  };
  const clearDrag = () => {
    draggedTag.current = null;
    setDragOverDances(false);
  };
  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (draggedTag.current === null || !event.dataTransfer.types.includes(tagDragType)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverDances(true);
  };
  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setDragOverDances(false);
    }
  };
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (draggedTag.current === null || !event.dataTransfer.types.includes(tagDragType)) return;
    event.preventDefault();
    const tag = event.dataTransfer.getData(tagDragType);
    if (tag === draggedTag.current) moveToDances(tag);
    clearDrag();
  };

  return (
    <section className="library-workflow-top-tags" role="group" aria-label={ariaLabel}>
      {(showTitle || bulkAction) && (
        <div className="library-workflow-top-tags__heading">
          {showTitle && <h3>Теги</h3>}
          {bulkAction}
        </div>
      )}
      {(['dance', 'general'] as const).map((type) => {
        const dance = type === 'dance';
        const label = dance ? 'Танцы' : 'Остальные теги';
        return (
          <div
            key={type}
            ref={dance ? danceTagsRef : undefined}
            className="library-workflow-top-tags__section"
            role="group"
            aria-label={label}
            tabIndex={dance ? -1 : undefined}
            data-drag-over={dance && dragOverDances ? 'true' : undefined}
            onDragOver={dance ? handleDragOver : undefined}
            onDragLeave={dance ? handleDragLeave : undefined}
            onDrop={dance ? handleDrop : undefined}
          >
            <strong>{label}</strong>
            <LibraryTagSet
              type={type}
              tags={tags.filter((tag) => getLibraryTagType(tag, tagTypesByName) === type)}
              className="library-tag-set--wrapped"
              renderTag={(tag) => {
                const movable = canMove(tag);
                return (
                  <Chip
                    label={tag}
                    className="library-tag-chip"
                    toggle={{
                      ...getToggleState(tag),
                      onChange: (included) => onToggle(tag, included),
                      onKeyDown: movable
                        ? (event) => {
                            if (!event.altKey || event.key !== 'ArrowUp') return;
                            event.preventDefault();
                            moveToDances(tag);
                            danceTagsRef.current?.focus();
                          }
                        : undefined,
                    }}
                    drag={
                      movable
                        ? {
                            hint: `${tag} · Перетащить в «Танцы» или нажать Alt+↑`,
                            onStart: (event) => {
                              draggedTag.current = tag;
                              event.dataTransfer.setData(tagDragType, tag);
                              event.dataTransfer.effectAllowed = 'move';
                            },
                            onEnd: clearDrag,
                          }
                        : undefined
                    }
                  />
                );
              }}
              editor={{
                label: dance ? 'Добавить танец' : 'Добавить тег',
                availableTags: availableTagNames,
                tagTypesByName,
                excludedTags: tags,
                onAdd,
                onCreate,
                dropdownClassName: 'library-workflow-tag-picker-panel',
              }}
            />
          </div>
        );
      })}
    </section>
  );
};
