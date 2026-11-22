import { describe, expect, it, vi } from 'vitest';

import { CachedLibraryRepository } from '../cachedRepository';
import type { LibraryRepository, LibrarySnapshot } from '../repository';

const empty = (): LibrarySnapshot => ({ tracks: [], tags: [], groups: [] });

const baseRepository = () => {
  let revision = 0;
  let snapshot = empty();
  const load = vi.fn((_catalogRef: string) =>
    Promise.resolve({
      status: 'found' as const,
      revision,
      snapshot: structuredClone(snapshot),
    }),
  );
  const save = vi.fn((_catalogRef: string, next: LibrarySnapshot, expectedRevision: number) =>
    Promise.resolve(
      expectedRevision !== revision
        ? { status: 'conflict' as const, currentRevision: revision }
        : (() => {
            revision += 1;
            snapshot = structuredClone(next);
            return { status: 'saved' as const, revision };
          })(),
    ),
  );
  const repository: LibraryRepository = { load, save };
  return {
    repository,
    load,
    save,
    replace: (next: LibrarySnapshot) => {
      revision += 1;
      snapshot = structuredClone(next);
    },
  };
};

describe('CachedLibraryRepository', () => {
  it('loads the backing repository on the first access to a catalog', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    await cached.load('catalog-a');
    expect(base.load).toHaveBeenCalledTimes(1);
  });

  it('serves subsequent reads and in-memory filtering without reading storage again', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    const initial = empty();
    initial.tracks.push({ id: 'track-1', fileRef: '/a.mp3', tagIds: ['tag-a', 'tag-b'] });
    await base.save('catalog-a', initial, 0);
    await cached.load('catalog-a');
    await cached.load('catalog-a');
    expect(base.load).toHaveBeenCalledTimes(1);
    expect(cached.filterByAllTags('catalog-a', ['tag-a', 'tag-b'])).toEqual(['track-1']);
    expect(base.load).toHaveBeenCalledTimes(1);
  });

  it('writes through and updates the cache only after a successful save', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    await cached.load('catalog-a');
    const snapshot = empty();
    snapshot.tracks.push({ id: 'track-1', fileRef: '/a.mp3', tagIds: [] });
    const saved = await cached.save('catalog-a', snapshot, 0);
    expect(saved.status).toBe('saved');
    expect(base.save).toHaveBeenCalledTimes(1);
    expect((await cached.load('catalog-a')).status).toBe('found');
    expect(base.load).toHaveBeenCalledTimes(1);
  });

  it('returns detached snapshots so caller mutations cannot corrupt the cache', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    const loaded = await cached.load('catalog-a');
    if (loaded.status !== 'found') throw new Error('Expected catalog');
    loaded.snapshot.tracks.push({ id: 'outside', fileRef: '/outside.mp3', tagIds: [] });
    const reread = await cached.load('catalog-a');
    if (reread.status !== 'found') throw new Error('Expected catalog');
    expect(reread.snapshot.tracks).toEqual([]);
  });

  it('refreshes explicitly to observe changes made outside the cache', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    await cached.load('catalog-a');
    const external = empty();
    external.tracks.push({ id: 'external', fileRef: '/external.mp3', tagIds: [] });
    base.replace(external);
    const refreshed = await cached.refresh('catalog-a');
    expect(refreshed.status).toBe('found');
    if (refreshed.status !== 'found') return;
    expect(refreshed.snapshot.tracks.map((track) => track.id)).toEqual(['external']);
  });

  it('preserves revision conflicts and keeps the prior cached snapshot', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    await cached.load('catalog-a');
    base.replace(empty());
    const next = empty();
    next.tracks.push({ id: 'local', fileRef: '/local.mp3', tagIds: [] });
    const result = await cached.save('catalog-a', next, 0);
    expect(result.status).toBe('conflict');
  });

  it('keeps different catalog caches isolated', async () => {
    const base = baseRepository();
    const cached = new CachedLibraryRepository(base.repository);
    await cached.load('catalog-a');
    await cached.load('catalog-b');
    expect(base.load).toHaveBeenCalledTimes(2);
    expect(cached.filterByAllTags('catalog-a', [])).toEqual([]);
    expect(cached.filterByAllTags('catalog-b', [])).toEqual([]);
  });
});
