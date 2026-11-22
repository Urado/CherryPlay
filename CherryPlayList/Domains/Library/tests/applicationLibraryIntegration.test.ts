import { describe, expect, it, vi } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../fileStore';
import { InMemoryLibraryRepository } from '../repository';

class TestFileStore implements LibraryFileStore {
  copyToLibrary(sourceFile: string, directory: string) {
    return Promise.resolve({ status: 'copied' as const, fileRef: `${directory}/${sourceFile}` });
  }
}

describe('LibraryApplication with an in-memory Library', () => {
  it('loads once and serves repeated filtering from the opened model', async () => {
    const repository = new InMemoryLibraryRepository();
    const load = vi.spyOn(repository, 'load');
    const app = new LibraryApplication(repository, 'library', new TestFileStore());

    const track = await app.importFile('song.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);
    await app.assignTagToTrack(track.trackId, tag.id);
    const loadsAfterChanges = load.mock.calls.length;

    expect(await app.filterByTags([tag.id])).toEqual([track.trackId]);
    expect(await app.filterByTags([tag.id])).toEqual([track.trackId]);
    expect(load).toHaveBeenCalledTimes(loadsAfterChanges);
  });

  it('persists explicit saves and restores all model changes after reopening', async () => {
    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new TestFileStore());
    const imported = await app.importFile('song.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);
    await app.assignTagToTrack(imported.trackId, tag.id);
    const group = await app.createTrackGroup([imported.trackId]);

    const reopened = new LibraryApplication(repository, 'library', new TestFileStore());
    expect(await reopened.filterByTags([tag.id])).toEqual([imported.trackId]);
    expect(await reopened.commonTagIds(group.id)).toEqual([tag.id]);
  });

  it('does not expose a failed write as saved state after reopening', async () => {
    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new TestFileStore());
    const imported = await app.importFile('song.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);
    const save = vi.spyOn(repository, 'save').mockResolvedValueOnce({
      status: 'error',
      error: new Error('disk unavailable'),
    });

    await expect(app.assignTagToTrack(imported.trackId, tag.id)).rejects.toThrow();
    save.mockRestore();

    const reopened = new LibraryApplication(repository, 'library', new TestFileStore());
    expect(await reopened.filterByTags([tag.id])).toEqual([]);
  });
});
