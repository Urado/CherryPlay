import {
  getPartyThemeOrDefault,
  type DanceBookNoteViewProps,
  type PlaybackState,
  type PartyThemeId,
  type PlayerItem,
} from '@cherryplay/components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DanceBookSnapshot } from '../domain/danceBook';
import {
  DANCE_BOOK_MAX_NOTE_LENGTH,
  getDanceBookNote,
  getDetachedDanceBookNotes,
} from '../domain/danceBook';
import { useDanceBook } from '../hooks/useDanceBook';

import { DanceBookTrackNoteView } from './DanceBookTrackNoteView';
import './DanceBookPanel.css';

interface DanceBookPanelProps {
  partyId: string | null;
  themeId: PartyThemeId;
  items: PlayerItem[];
  playbackState: PlaybackState | null;
  isSnapshotCurrent: boolean;
}

interface DanceBookTrackAccessoryProps {
  partyId: string | null;
  themeId: PartyThemeId;
  item: PlayerItem;
  isCancelled?: boolean;
}

export const DanceBookTrackAccessory = ({
  partyId,
  themeId,
  item,
  isCancelled = false,
}: DanceBookTrackAccessoryProps) => {
  const { notes, save } = useDanceBook(partyId, null);
  const note = partyId ? getDanceBookNote(notes, partyId, item.id) : undefined;
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
  const toggle = useCallback(() => {
    if (isOpen) {
      close(true);
      return;
    }
    setDraft(note?.text ?? '');
    setIsOpen(true);
  }, [close, isOpen, note?.text]);

  const changeDraft = useCallback((value: string) => {
    setSaveFailed(false);
    setDraft(Array.from(value).slice(0, DANCE_BOOK_MAX_NOTE_LENGTH).join(''));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const popup = popoverRef.current;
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
  const NoteView: React.ComponentType<DanceBookNoteViewProps> =
    getPartyThemeOrDefault(themeId).components.DanceBookNoteView ?? DanceBookTrackNoteView;

  return (
    <NoteView
      itemId={item.id}
      itemName={item.name}
      isCancelled={isCancelled}
      hasNote={Boolean(note?.text)}
      isOpen={isOpen}
      draft={draft}
      saveFailed={saveFailed}
      maxLength={DANCE_BOOK_MAX_NOTE_LENGTH}
      disabled={!partyId}
      anchorName={anchorName}
      triggerRef={triggerRef}
      popoverRef={popoverRef}
      textareaRef={textareaRef}
      onToggle={toggle}
      onChange={changeDraft}
      onCancel={() => close(false)}
      onSave={() => close(true)}
    />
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
  themeId,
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
              <DanceBookTrackAccessory partyId={partyId} themeId={themeId} item={item} />
            </div>
          </div>
        );
      })}
    </>
  );
};
