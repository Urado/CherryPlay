import { describe, expect, it } from 'vitest';

import {
  DANCE_BOOK_MAX_NOTE_LENGTH,
  deleteDanceBookNote,
  getActiveDanceBookNotes,
  getDanceBookNote,
  getDetachedDanceBookNotes,
  reconcileDanceBookNotes,
  saveDanceBookNote,
  type DanceBookNote,
  type DanceBookSnapshot,
} from './danceBook';

const partyId = 'party-1';
const itemId = 'item-1';

const makeNote = (overrides: Partial<DanceBookNote> = {}): DanceBookNote => ({
  partyId,
  itemId,
  text: 'С Петей',
  lastKnownName: 'Вальс',
  isDetached: false,
  ...overrides,
});

const makeSnapshot = (
  items: DanceBookSnapshot['items'],
  snapshotPartyId = partyId,
): DanceBookSnapshot => ({
  kind: 'authoritative-current-full-playlist',
  partyId: snapshotPartyId,
  items,
});

describe('dance book domain', () => {
  it('creates a note for a party item', () => {
    const result = saveDanceBookNote([], partyId, itemId, 'С Петей', 'Вальс');

    expect(result).toEqual({
      ok: true,
      notes: [makeNote()],
    });
  });

  it('updates the single note for the same party item', () => {
    const result = saveDanceBookNote(
      [makeNote()],
      partyId,
      itemId,
      'После финала',
      'Танго',
    );

    expect(result).toEqual({
      ok: true,
      notes: [
        makeNote({ text: 'После финала', lastKnownName: 'Танго' }),
      ],
    });
  });

  it('removes a note when its text is cleared or whitespace only', () => {
    const notes = [makeNote()];

    expect(saveDanceBookNote(notes, partyId, itemId, '', 'Вальс')).toEqual({
      ok: true,
      notes: [],
    });
    expect(saveDanceBookNote(notes, partyId, itemId, ' \n\t ', 'Вальс')).toEqual({
      ok: true,
      notes: [],
    });
  });

  it('accepts exactly the maximum number of Unicode code points', () => {
    const text = '😀'.repeat(DANCE_BOOK_MAX_NOTE_LENGTH);
    const result = saveDanceBookNote([], partyId, itemId, text, 'Вальс');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.notes[0]?.text).toBe(text);
    }
  });

  it('rejects a note above the maximum without changing existing notes', () => {
    const notes = [makeNote()];
    const result = saveDanceBookNote(
      notes,
      partyId,
      itemId,
      '😀'.repeat(DANCE_BOOK_MAX_NOTE_LENGTH + 1),
      'Вальс',
    );

    expect(result).toEqual({ ok: false, reason: 'note-too-long' });
    expect(notes).toEqual([makeNote()]);
  });

  it('counts Unicode code points rather than UTF-16 code units', () => {
    const text = '😀'.repeat(DANCE_BOOK_MAX_NOTE_LENGTH);
    const result = saveDanceBookNote([], partyId, itemId, text, 'Вальс');

    expect(result.ok).toBe(true);
  });

  it('rejects blank party and item identities', () => {
    expect(saveDanceBookNote([], '', itemId, 'Текст', 'Вальс')).toEqual({
      ok: false,
      reason: 'invalid-identity',
    });
    expect(saveDanceBookNote([], partyId, '  ', 'Текст', 'Вальс')).toEqual({
      ok: false,
      reason: 'invalid-identity',
    });
  });

  it('isolates notes by party and item identity, even when names match', () => {
    const notes = [
      makeNote(),
      makeNote({ itemId: 'item-2', lastKnownName: 'Вальс' }),
      makeNote({ partyId: 'party-2' }),
    ];

    expect(getDanceBookNote(notes, partyId, itemId)).toEqual(makeNote());
    expect(getDanceBookNote(notes, partyId, 'item-2')).toEqual(
      makeNote({ itemId: 'item-2', lastKnownName: 'Вальс' }),
    );
    expect(getDanceBookNote(notes, 'party-2', itemId)).toEqual(
      makeNote({ partyId: 'party-2' }),
    );
    expect(saveDanceBookNote(notes, 'party-2', itemId, 'Другая заметка', 'Вальс').ok)
      .toBe(true);
  });

  it('preserves a note through reorder and rename while identity remains', () => {
    const notes = [makeNote()];
    const renamedReorderedAndCancelled = makeSnapshot([
      { id: 'item-2', name: 'Фокстрот' },
      { id: itemId, name: 'Медленный вальс' },
    ]);
    const result = reconcileDanceBookNotes(notes, renamedReorderedAndCancelled);

    expect(result).toEqual([
      makeNote({ lastKnownName: 'Медленный вальс', isDetached: false }),
    ]);
  });

  it('detaches a note only when an authoritative full snapshot omits its item', () => {
    const result = reconcileDanceBookNotes(
      [makeNote()],
      makeSnapshot([{ id: 'item-2', name: 'Фокстрот' }]),
    );

    expect(result).toEqual([makeNote({ isDetached: true })]);
  });

  it('keeps notes unchanged without a successful complete snapshot', () => {
    const notes = [makeNote()];

    expect(reconcileDanceBookNotes(notes, null)).toEqual(notes);
    expect(reconcileDanceBookNotes(notes, makeSnapshot([], '  '))).toEqual(notes);
    expect(reconcileDanceBookNotes(notes, makeSnapshot([], 'party-2'))).toEqual(
      notes,
    );
  });

  it('retains the last name observed before removal', () => {
    const renamed = reconcileDanceBookNotes(
      [makeNote()],
      makeSnapshot([{ id: itemId, name: 'Танго' }]),
    );
    const removed = reconcileDanceBookNotes(renamed, makeSnapshot([]));

    expect(removed).toEqual([
      makeNote({ lastKnownName: 'Танго', isDetached: true }),
    ]);
  });

  it('does not infer a unique item from duplicate IDs in a snapshot', () => {
    const notes = [makeNote()];
    const result = reconcileDanceBookNotes(
      notes,
      makeSnapshot([
        { id: itemId, name: 'Первое название' },
        { id: itemId, name: 'Второе название' },
      ]),
    );

    expect(result).toEqual(notes);
  });

  it('keeps detached notes editable and preserves their last known name', () => {
    const detachedNote = makeNote({ isDetached: true });
    const result = saveDanceBookNote(
      [detachedNote],
      partyId,
      itemId,
      'Новая договорённость',
      'Изменившееся название',
    );

    expect(result).toEqual({
      ok: true,
      notes: [
        makeNote({
          text: 'Новая договорённость',
          isDetached: true,
        }),
      ],
    });
  });

  it('lists detached notes separately and allows clearing one', () => {
    const notes = [makeNote(), makeNote({ itemId: 'item-2', isDetached: true })];

    expect(getActiveDanceBookNotes(notes, partyId)).toEqual([makeNote()]);
    expect(getDetachedDanceBookNotes(notes, partyId)).toEqual([
      makeNote({ itemId: 'item-2', isDetached: true }),
    ]);
    expect(deleteDanceBookNote(notes, partyId, 'item-2')).toEqual([makeNote()]);
  });

  it('reattaches a detached note when the same item identity returns', () => {
    const result = reconcileDanceBookNotes(
      [makeNote({ isDetached: true })],
      makeSnapshot([{ id: itemId, name: 'Восстановленный вальс' }]),
    );

    expect(result).toEqual([
      makeNote({ lastKnownName: 'Восстановленный вальс', isDetached: false }),
    ]);
  });

  it('does not reattach a note to a new item with the same name', () => {
    const result = reconcileDanceBookNotes(
      [makeNote({ isDetached: true })],
      makeSnapshot([{ id: 'new-item', name: 'Вальс' }]),
    );

    expect(result).toEqual([makeNote({ isDetached: true })]);
  });

  it('keeps notes from another party untouched when reconciling a playlist', () => {
    const notes = [makeNote(), makeNote({ partyId: 'party-2' })];
    const result = reconcileDanceBookNotes(
      notes,
      makeSnapshot([{ id: 'item-2', name: 'Фокстрот' }]),
    );

    expect(result).toEqual([
      makeNote({ isDetached: true }),
      makeNote({ partyId: 'party-2' }),
    ]);
  });
});
