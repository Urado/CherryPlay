export const DANCE_BOOK_MAX_NOTE_LENGTH = 2000;

export type DanceBookNote = {
  partyId: string;
  itemId: string;
  text: string;
  lastKnownName: string;
  isDetached: boolean;
};

export type DanceBookSnapshot = {
  kind: 'authoritative-current-full-playlist';
  partyId: string;
  items: ReadonlyArray<{ id: string; name: string }>;
};

export type SaveDanceBookNoteResult =
  | { ok: true; notes: DanceBookNote[] }
  | { ok: false; reason: 'invalid-identity' | 'note-too-long' };

const noteLength = (text: string): number => Array.from(text).length;

export const getDanceBookNoteKey = (partyId: string, itemId: string): string =>
  JSON.stringify([partyId, itemId]);

export const getDanceBookNote = (
  notes: ReadonlyArray<DanceBookNote>,
  partyId: string,
  itemId: string,
): DanceBookNote | undefined =>
  notes.find((note) => note.partyId === partyId && note.itemId === itemId);

export const saveDanceBookNote = (
  notes: ReadonlyArray<DanceBookNote>,
  partyId: string,
  itemId: string,
  text: string,
  itemName: string,
): SaveDanceBookNoteResult => {
  if (!partyId.trim() || !itemId.trim()) {
    return { ok: false, reason: 'invalid-identity' };
  }

  if (noteLength(text) > DANCE_BOOK_MAX_NOTE_LENGTH) {
    return { ok: false, reason: 'note-too-long' };
  }

  const existingNote = getDanceBookNote(notes, partyId, itemId);
  const updatedNotes = notes.filter(
    (note) => note.partyId !== partyId || note.itemId !== itemId,
  );

  if (!text.trim()) {
    return { ok: true, notes: updatedNotes };
  }

  return {
    ok: true,
    notes: [
      ...updatedNotes,
      {
        partyId,
        itemId,
        text,
        lastKnownName: existingNote?.isDetached
          ? existingNote.lastKnownName
          : itemName,
        isDetached: existingNote?.isDetached ?? false,
      },
    ],
  };
};

export const deleteDanceBookNote = (
  notes: ReadonlyArray<DanceBookNote>,
  partyId: string,
  itemId: string,
): DanceBookNote[] =>
  notes.filter((note) => note.partyId !== partyId || note.itemId !== itemId);

export const reconcileDanceBookNotes = (
  notes: ReadonlyArray<DanceBookNote>,
  snapshot: DanceBookSnapshot | null,
): DanceBookNote[] => {
  if (!snapshot || !snapshot.partyId.trim()) {
    return [...notes];
  }

  const itemsById = new Map<string, { id: string; name: string }>();
  const ambiguousItemIds = new Set<string>();

  for (const item of snapshot.items) {
    if (itemsById.has(item.id)) {
      ambiguousItemIds.add(item.id);
    } else {
      itemsById.set(item.id, item);
    }
  }

  return notes.map((note) => {
    if (note.partyId !== snapshot.partyId || ambiguousItemIds.has(note.itemId)) {
      return note;
    }

    const currentItem = itemsById.get(note.itemId);

    if (!currentItem) {
      return { ...note, isDetached: true };
    }

    return {
      ...note,
      lastKnownName: currentItem.name,
      isDetached: false,
    };
  });
};

export const getActiveDanceBookNotes = (
  notes: ReadonlyArray<DanceBookNote>,
  partyId: string,
): DanceBookNote[] =>
  notes.filter((note) => note.partyId === partyId && !note.isDetached);

export const getDetachedDanceBookNotes = (
  notes: ReadonlyArray<DanceBookNote>,
  partyId: string,
): DanceBookNote[] =>
  notes.filter((note) => note.partyId === partyId && note.isDetached);
