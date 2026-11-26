import { useCallback, useEffect, useMemo, useState } from 'react';

import type { DanceBookNote, DanceBookSnapshot } from '../domain/danceBook';
import {
  deleteDanceBookNote,
  reconcileDanceBookNotes,
  saveDanceBookNote,
} from '../domain/danceBook';

const STORAGE_KEY = 'cherryplay:dance-book:v1';
const CHANNEL_NAME = 'cherryplay:dance-book:v1';

const isDanceBookNote = (value: unknown): value is DanceBookNote => {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;

  return (
    typeof note.partyId === 'string' &&
    typeof note.itemId === 'string' &&
    typeof note.text === 'string' &&
    typeof note.lastKnownName === 'string' &&
    typeof note.isDetached === 'boolean'
  );
};

const readNotes = (): DanceBookNote[] => {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (!saved) return [];

  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed)) return [];

  return parsed.filter(isDanceBookNote);
};

export const useDanceBook = (partyId: string | null, snapshot: DanceBookSnapshot | null) => {
  const [notes, setNotes] = useState<DanceBookNote[]>([]);
  const [storageError, setStorageError] = useState(false);

  const refresh = useCallback(() => {
    try {
      setNotes(readNotes());
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const channel =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) refresh();
    };
    const handleMessage = () => refresh();

    window.addEventListener('storage', handleStorage);
    channel?.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.removeEventListener('message', handleMessage);
      channel?.close();
    };
  }, [refresh]);

  useEffect(() => {
    if (!partyId || !snapshot || snapshot.partyId !== partyId) return;

    try {
      const currentNotes = readNotes();
      const reconciled = reconcileDanceBookNotes(currentNotes, snapshot);
      if (JSON.stringify(currentNotes) !== JSON.stringify(reconciled)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reconciled));
        setNotes(reconciled);
      }
    } catch {
      setStorageError(true);
    }
  }, [partyId, snapshot]);

  const save = useCallback(
    (itemId: string, text: string, itemName: string) => {
      if (!partyId) return false;

      try {
        const currentNotes = readNotes();
        const result = saveDanceBookNote(currentNotes, partyId, itemId, text, itemName);
        if (!result.ok) return false;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result.notes));
        setNotes(result.notes);
        setStorageError(false);
        window.dispatchEvent(new Event('dance-book-updated'));
        return true;
      } catch {
        setStorageError(true);
        return false;
      }
    },
    [partyId],
  );

  const remove = useCallback(
    (itemId: string) => {
      if (!partyId) return false;

      try {
        const currentNotes = readNotes();
        const updatedNotes = deleteDanceBookNote(currentNotes, partyId, itemId);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedNotes));
        setNotes(updatedNotes);
        setStorageError(false);
        window.dispatchEvent(new Event('dance-book-updated'));
        return true;
      } catch {
        setStorageError(true);
        return false;
      }
    },
    [partyId],
  );

  useEffect(() => {
    const channel =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);
    const handleUpdate = () => channel?.postMessage('updated');
    window.addEventListener('dance-book-updated', handleUpdate);
    return () => {
      window.removeEventListener('dance-book-updated', handleUpdate);
      channel?.close();
    };
  }, []);

  const partyNotes = useMemo(
    () => notes.filter((note) => note.partyId === partyId),
    [notes, partyId],
  );

  return { notes: partyNotes, storageError, save, remove };
};
