import { describe, expect, it, vi } from 'vitest';

import { LibraryApplication } from '../application';
import type { LibraryRepository } from '../repository';

describe('single-file import placement', () => {
  it('copies the selected audio into the flat library and preserves the source', async () => {
    const files = {
      copyToLibrary: vi.fn(() =>
        Promise.resolve({
          status: 'copied' as const,
          fileRef: '/library/song.mp3',
        }),
      ),
    };
    const repository = createRepository();
    const application = new LibraryApplication(repository, '/library/library.json', files);

    const result = await application.importFile('/source/song.mp3');

    expect(result.status).toBe('imported');
    expect(files.copyToLibrary).toHaveBeenCalledWith('/source/song.mp3', '/library');
    expect(repository.savedTracks()[0].fileRef).toBe('/library/song.mp3');
  });

  it('resolves a name collision without overwriting an existing library file', async () => {
    const files = {
      copyToLibrary: vi.fn(() =>
        Promise.resolve({
          status: 'copied' as const,
          fileRef: '/library/song (2).mp3',
        }),
      ),
    };
    const repository = createRepository();
    const application = new LibraryApplication(repository, '/library/library.json', files);

    await application.importFile('/source/song.mp3');

    expect(files.copyToLibrary).toHaveBeenCalledWith('/source/song.mp3', '/library');
    expect(repository.savedTracks()[0].fileRef).toBe('/library/song (2).mp3');
  });

  it('does not copy again when the source was already imported', async () => {
    const files = {
      copyToLibrary: vi.fn(() =>
        Promise.resolve({
          status: 'copied' as const,
          fileRef: '/library/song.mp3',
        }),
      ),
    };
    const application = new LibraryApplication(createRepository(), '/library/library.json', files);

    await application.importFile('/source/song.mp3');
    const result = await application.importFile('/source/song.mp3');

    expect(result.status).toBe('already-imported');
    expect(files.copyToLibrary).toHaveBeenCalledTimes(1);
  });

  it('does not register a track when copying fails', async () => {
    const files = {
      copyToLibrary: vi.fn(() =>
        Promise.resolve({
          status: 'error' as const,
          error: new Error('disk full'),
        }),
      ),
    };
    const repository = createRepository();
    const application = new LibraryApplication(repository, '/library/library.json', files);

    await expect(application.importFile('/source/song.mp3')).rejects.toThrow('disk full');
    expect(repository.savedTracks()).toHaveLength(0);
  });
});

const createRepository = () => {
  const snapshots = new Map<
    string,
    { revision: number; tracks: Array<{ id: string; fileRef: string; tagIds: string[] }> }
  >();
  const repository: LibraryRepository = {
    load(ref) {
      const entry = snapshots.get(ref);
      return Promise.resolve(
        entry
          ? {
              status: 'found' as const,
              ...structuredClone(entry),
              snapshot: { tracks: structuredClone(entry.tracks), tags: [], groups: [] },
            }
          : { status: 'not-found' as const },
      );
    },
    save(ref, snapshot, expectedRevision) {
      const revision = snapshots.get(ref)?.revision ?? 0;
      if (revision !== expectedRevision)
        return Promise.resolve({ status: 'conflict' as const, currentRevision: revision });
      snapshots.set(ref, { revision: revision + 1, tracks: structuredClone(snapshot.tracks) });
      return Promise.resolve({ status: 'saved' as const, revision: revision + 1 });
    },
  };
  return Object.assign(repository, {
    savedTracks: () => snapshots.values().next().value?.tracks ?? [],
  });
};
