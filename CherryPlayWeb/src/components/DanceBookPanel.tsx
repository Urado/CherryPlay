import type { PlaybackState, PlayerItem } from '@cherryplay/components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DanceBookSnapshot } from '../domain/danceBook';
import {
  DANCE_BOOK_MAX_NOTE_LENGTH,
  getDanceBookNote,
  getDetachedDanceBookNotes,
} from '../domain/danceBook';
import { useDanceBook } from '../hooks/useDanceBook';

import './DanceBookPanel.css';

interface DanceBookPanelProps {
  partyId: string | null;
  items: PlayerItem[];
  playbackState: PlaybackState | null;
  isSnapshotCurrent: boolean;
}

interface DanceBookTrackAccessoryProps {
  partyId: string | null;
  item: PlayerItem;
  isCancelled?: boolean;
}

export const DanceBookTrackAccessory = ({ partyId, item, isCancelled = false }: DanceBookTrackAccessoryProps) => {
  const { notes, save } = useDanceBook(partyId, null);
  const note = partyId ? getDanceBookNote(notes, partyId, item.id) : undefined;
  const triggerLabel = note?.text ? `Заметка есть: ${item.name}` : `Добавить заметку: ${item.name}`;
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const toggle = () => {
    if (isOpen) {
      close(true);
      return;
    }
    setDraft(note?.text ?? '');
    setIsOpen(true);
  };
  const close = useCallback((commit: boolean) => {
    if (commit && partyId && !save(item.id, draft, item.name)) {
      setSaveFailed(true);
      return;
    }
    setSaveFailed(false);
    if (!commit) setDraft(note?.text ?? '');
    setIsOpen(false);
    triggerRef.current?.focus();
  }, [draft, item.id, item.name, note?.text, partyId, save]);

  useEffect(() => {
    if (!isOpen) return;
    const popup = popoverRef.current as (HTMLDivElement & { showPopover?: () => void }) | null;
    popup?.setAttribute('popover', 'manual');
    popup?.showPopover?.();
    textareaRef.current?.focus();
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !popoverRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) close(true);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [close, isOpen]);

  const anchorName = `--dance-book-${item.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  return (
    <div className="dance-book-inline-entry">
      <button ref={triggerRef} className="dance-book-inline-trigger" style={{ anchorName } as import('react').CSSProperties} type="button" title={triggerLabel} aria-label={triggerLabel} aria-haspopup="dialog" aria-expanded={isOpen} aria-controls={`dance-book-popup-${item.id}`} onClick={toggle}>
        <svg className="dance-book-note-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none">
          <path d="M5 2.75h6.25L16.5 8v8.75a.5.5 0 0 1-.5.5H5a1.5 1.5 0 0 1-1.5-1.5v-11A2 2 0 0 1 5 2.75Z" />
          <path d="M11 3v5h5M6.5 11h7M6.5 14h7" />
        </svg>
        <span className={note?.text ? 'dance-book-note-indicator is-saved' : 'dance-book-note-indicator'} aria-hidden="true" />
      </button>
      {isOpen && <div id={`dance-book-popup-${item.id}`} ref={popoverRef} className="dance-book-popover" style={{ positionAnchor: anchorName } as import('react').CSSProperties} role="dialog" aria-label={`Заметка: ${item.name}`}>{isCancelled && <span className="dance-book-cancelled-status">Пункт отменён</span>}<p className="dance-book-popover-description">Личные заметки к пунктам программы сохраняются только в этом браузере.</p><textarea ref={textareaRef}
        id={`dance-book-inline-${item.id}`}
        aria-label={`Заметка: ${item.name}`}
        className="dance-book-inline-textarea"
        rows={2}
        value={draft}
        disabled={!partyId}
        onChange={(event) => {
          setSaveFailed(false);
          const value = Array.from(event.target.value).slice(0, DANCE_BOOK_MAX_NOTE_LENGTH).join('');
          setDraft(value);
        }}
      /><span>{Array.from(draft).length}/{DANCE_BOOK_MAX_NOTE_LENGTH}</span>{saveFailed && <span role="alert">Не удалось сохранить заметку. Черновик сохранён в этом окне.</span>}<div className="dance-book-popover-actions"><button type="button" onClick={() => close(false)}>Отмена изменений</button><button type="button" onClick={() => close(true)}>Готово</button></div></div>}
    </div>
  );
};

type TrackEntry = {
  item: PlayerItem;
  isCancelled: boolean;
};

const collectTracks = (
  items: PlayerItem[],
  playbackState: PlaybackState | null,
  parentCancelled = false,
): TrackEntry[] =>
  items.flatMap((item) => {
    const isCancelled = Boolean(
      parentCancelled ||
      (item.type === 'group'
        ? playbackState?.disabledGroupIds.includes(item.id)
        : playbackState?.disabledTrackIds.includes(item.id)),
    );

    if (item.type === 'group') {
      return collectTracks(item.items ?? [], playbackState, isCancelled);
    }

    return [{ item, isCancelled }];
  });

export const DanceBookPanel = ({
  partyId,
  items,
  playbackState,
  isSnapshotCurrent,
}: DanceBookPanelProps) => {
  const tracks = useMemo(() => collectTracks(items, playbackState), [items, playbackState]);
  const snapshot = useMemo<DanceBookSnapshot | null>(
    () =>
      partyId && isSnapshotCurrent
        ? {
            kind: 'authoritative-current-full-playlist',
            partyId,
            items: tracks.map(({ item }) => ({ id: item.id, name: item.name })),
          }
        : null,
    [partyId, isSnapshotCurrent, tracks],
  );
  const { notes, storageError } = useDanceBook(partyId, snapshot);
  const detachedNotes = getDetachedDanceBookNotes(notes, partyId ?? '');

  return (
    <>
      {storageError && <span role="alert">Не удалось сохранить заметки в браузере.</span>}
      {!partyId && <p role="status">Заметки появятся после загрузки идентификатора вечеринки.</p>}
      {detachedNotes.map((note) => {
        const item: PlayerItem = {
          id: note.itemId,
          type: 'track',
          name: note.lastKnownName,
          displayOrder: Number.MAX_SAFE_INTEGER,
          level: 0,
        };

        return (
          <div className="party-playlist-item party-playlist-item--track dance-book-detached-row" role="listitem" key={note.itemId}>
            <div className="party-playlist-item-row">
              <div className="party-playlist-item-state">
                <div className="party-playlist-item-circle" data-state="disabled" aria-hidden="true">×</div>
              </div>
              <div className="party-playlist-item-info">
                <span className="party-playlist-item-name dance-book-detached-name">{note.lastKnownName}</span>
              </div>
              <DanceBookTrackAccessory partyId={partyId} item={item} />
            </div>
          </div>
        );
      })}
    </>
  );
};
