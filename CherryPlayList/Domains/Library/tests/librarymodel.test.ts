import { describe, expect, it, vi } from 'vitest';

import { TagType } from '..';
import { Library } from '../library';

const emptySnapshot = () => ({ tracks: [], tags: [], groups: [] });

describe('in-memory Library model', () => {
  it('restores its complete model once and serves repeated reads from memory', async () => {
    const load = vi.fn(() =>
      Promise.resolve({
        status: 'found' as const,
        revision: 4,
        snapshot: emptySnapshot(),
      }),
    );
    const library = await Library.open({ load, save: vi.fn() }, 'catalog.json');

    expect(library.tracks()).toEqual([]);
    expect(library.tags()).toEqual([]);
    expect(library.tracks()).toEqual([]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps track, tag, and group changes in the model until explicitly saved', async () => {
    const repository = {
      load: vi.fn(() => Promise.resolve({ status: 'not-found' as const })),
      save: vi.fn(),
    };
    const library = await Library.open(repository, 'catalog.json');
    const tag = library.createTag('Waltz', TagType.Ordinary);
    const first = library.addTrack({ id: 'one', fileRef: 'one.mp3' });
    const second = library.addTrack({ id: 'two', fileRef: 'two.flac' });
    library.assignTag(first.id, tag.id);
    const group = library.createTrackGroup([first.id, second.id]);
    library.assignTagToGroup(group.id, tag.id);

    expect(library.commonTagIds(group.id)).toEqual([tag.id]);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('retains multiple file paths and content identity on a track snapshot', async () => {
    const library = await Library.open(
      { load: vi.fn(() => Promise.resolve({ status: 'not-found' as const })), save: vi.fn() },
      'catalog.json',
    );
    const input = {
      id: 'one',
      fileRef: 'Tango/one.mp3',
      fileRefs: ['Tango/one.mp3', 'Favorites/one-copy.mp3'],
      contentHash: 'sha256:one',
    };

    library.addTrack(input);

    const track = library.snapshot().tracks[0];
    if (!track) throw new Error('Expected a track snapshot');

    expect(track.id).toBe('one');
    expect(input.fileRefs).toContain(track.fileRef);
    expect(new Set(Reflect.get(track, 'fileRefs'))).toEqual(new Set(input.fileRefs));
    expect(Reflect.get(track, 'contentHash')).toBe(input.contentHash);
  });

  it('rejects placing one track into two groups without changing either group', async () => {
    const library = await Library.open(
      { load: vi.fn(() => Promise.resolve({ status: 'not-found' as const })), save: vi.fn() },
      'catalog.json',
    );
    library.addTrack({ id: 'one', fileRef: 'one.mp3' });
    const original = library.createTrackGroup(['one']);

    expect(() => library.createTrackGroup(['one'])).toThrow();
    expect(library.groups().map((group) => group.id)).toEqual([original.id]);
  });

  it('filters the current in-memory tracks using AND semantics', async () => {
    const library = await Library.open(
      { load: vi.fn(() => Promise.resolve({ status: 'not-found' as const })), save: vi.fn() },
      'catalog.json',
    );
    const firstTag = library.createTag('Dance', TagType.Dance);
    const secondTag = library.createTag('Finale', TagType.Ordinary);
    const first = library.addTrack({ id: 'one', fileRef: 'one.mp3' });
    const second = library.addTrack({ id: 'two', fileRef: 'two.mp3' });
    library.assignTag(first.id, firstTag.id);
    library.assignTag(first.id, secondTag.id);
    library.assignTag(second.id, firstTag.id);

    expect(library.filterByAllTags([firstTag.id, secondTag.id]).map((track) => track.id)).toEqual([
      'one',
    ]);
  });
});
