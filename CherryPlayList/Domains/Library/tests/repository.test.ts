import { describe, expect, it } from 'vitest';

import { InMemoryLibraryRepository } from '../repository';

const empty = { tracks: [], tags: [], groups: [] };
const seed = {
  tracks: [{ id: 't1', fileRef: 'song.mp3', tagIds: ['tag1'], bpm: 120, groupId: 'g1' }],
  tags: [{ id: 'tag1', name: 'Waltz', type: 'style' }],
  groups: [{ id: 'g1', trackIds: ['t1'] }],
};

describe('InMemoryLibraryRepository contract', () => {
  it('loads a saved snapshot and its revision', async () => {
    const repo = new InMemoryLibraryRepository();
    const saved = await repo.save('catalog-a', seed, 0);
    expect(saved).toMatchObject({ status: 'saved', revision: 1 });
    expect(await repo.load('catalog-a')).toEqual({ status: 'found', revision: 1, snapshot: seed });
  });

  it('reports missing without implicitly creating a catalog', async () => {
    const repo = new InMemoryLibraryRepository();
    expect(await repo.load('missing')).toEqual({ status: 'not-found' });
  });

  it('round-trips several relative paths and the content hash for one audio version', async () => {
    const repo = new InMemoryLibraryRepository();
    const snapshot = {
      tracks: [
        {
          id: 'track',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3', 'Favorites/song-copy.mp3'],
          contentHash: 'sha256:version-1',
          tagIds: [],
          bpm: 120,
        },
      ],
      tags: [],
      groups: [],
    };

    expect(await repo.save('catalog', snapshot, 0)).toMatchObject({ status: 'saved' });
    const loaded = await repo.load('catalog');
    if (loaded.status !== 'found') throw new Error('Expected the catalog to load');
    const track = loaded.snapshot.tracks[0];
    if (!track) throw new Error('Expected a persisted track');

    expect(track.id).toBe('track');
    expect(snapshot.tracks[0]?.fileRefs).toContain(track.fileRef);
    expect(new Set(Reflect.get(track, 'fileRefs'))).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );
    expect(Reflect.get(track, 'contentHash')).toBe('sha256:version-1');
  });

  it('rejects a physical path owned by more than one track', async () => {
    const repo = new InMemoryLibraryRepository();
    const snapshot = {
      tracks: [
        { id: 'first', fileRef: 'Tango/song.mp3', fileRefs: ['Tango/song.mp3'], tagIds: [] },
        {
          id: 'second',
          fileRef: 'Favorites/copy.mp3',
          fileRefs: ['Favorites/copy.mp3', 'Tango/song.mp3'],
          tagIds: [],
        },
      ],
      tags: [],
      groups: [],
    };

    expect(await repo.save('catalog', snapshot, 0)).toMatchObject({ status: 'invalid' });
    expect(await repo.load('catalog')).toEqual({ status: 'not-found' });
  });

  it('rejects duplicate paths within one track', async () => {
    const repo = new InMemoryLibraryRepository();
    const snapshot = {
      tracks: [
        {
          id: 'track',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3', 'Tango/song.mp3'],
          tagIds: [],
        },
      ],
      tags: [],
      groups: [],
    };

    expect(await repo.save('catalog', snapshot, 0)).toMatchObject({ status: 'invalid' });
  });

  it('accepts and round-trips an empty snapshot', async () => {
    const repo = new InMemoryLibraryRepository();
    await repo.save('empty', empty, 0);
    expect(await repo.load('empty')).toMatchObject({ status: 'found', snapshot: empty });
  });

  it('rejects stale revision without changing stored data', async () => {
    const repo = new InMemoryLibraryRepository();
    await repo.save('catalog', empty, 0);
    const next = { ...empty, tracks: [{ id: 't', fileRef: 't.mp3', tagIds: [], bpm: undefined }] };
    await repo.save('catalog', next, 1);
    expect(await repo.save('catalog', empty, 1)).toEqual({
      status: 'conflict',
      currentRevision: 2,
    });
    expect(await repo.load('catalog')).toMatchObject({ snapshot: next, revision: 2 });
  });

  it('rejects invalid references without overwriting existing catalog', async () => {
    const repo = new InMemoryLibraryRepository();
    await repo.save('catalog', empty, 0);
    const invalid = { ...seed, tracks: [{ ...seed.tracks[0], tagIds: ['missing'] }] };
    expect(await repo.save('catalog', invalid, 1)).toMatchObject({ status: 'invalid' });
    expect(await repo.load('catalog')).toMatchObject({ snapshot: empty, revision: 1 });
  });

  it('rejects duplicate IDs and groups with absent tracks', async () => {
    const repo = new InMemoryLibraryRepository();
    const duplicates = { ...seed, tracks: [...seed.tracks, ...seed.tracks] };
    expect(await repo.save('catalog', duplicates, 0)).toMatchObject({ status: 'invalid' });
    const dangling = { ...seed, groups: [{ id: 'g', trackIds: ['absent'] }] };
    expect(await repo.save('catalog', dangling, 0)).toMatchObject({ status: 'invalid' });
  });

  it('allows only one concurrent write against a revision', async () => {
    const repo = new InMemoryLibraryRepository();
    await repo.save('catalog', empty, 0);
    const outcomes = await Promise.all([
      repo.save('catalog', seed, 1),
      repo.save('catalog', empty, 1),
    ]);
    expect(outcomes.filter((result) => result.status === 'saved')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'conflict')).toHaveLength(1);
  });

  it('isolates saved snapshots from caller mutation', async () => {
    const repo = new InMemoryLibraryRepository();
    await repo.save('catalog', seed, 0);
    seed.tracks[0].tagIds.push('later');
    expect(await repo.load('catalog')).toMatchObject({
      snapshot: { tracks: [{ tagIds: ['tag1'] }] },
    });
  });
});
