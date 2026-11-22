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

describe('atomic application operations', () => {
  it('does not expose a failed in-memory change or persist it with the next command', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestFileStore();
    const app = new LibraryApplication(repository, 'library', files);
    const imported = await app.importFile('song.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);
    const save = vi.spyOn(repository, 'save').mockResolvedValueOnce({
      status: 'error',
      error: new Error('disk unavailable'),
    });

    await expect(app.assignTagToTrack(imported.trackId, tag.id)).rejects.toThrow();
    expect(await app.filterByTags([tag.id])).toEqual([]);

    save.mockRestore();
    await app.setBpmFromTaps(imported.trackId, [0, 500, 1000]);

    const reopened = new LibraryApplication(repository, 'library', files);
    expect(await reopened.filterByTags([tag.id])).toEqual([]);
  });

  it('preserves different concurrent edits to the same open library', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestFileStore();
    const app = new LibraryApplication(repository, 'library', files);
    const imported = await app.importFile('song.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);

    await Promise.all([
      app.assignTagToTrack(imported.trackId, tag.id),
      app.setBpmFromTaps(imported.trackId, [0, 500, 1000]),
    ]);

    const reopened = new LibraryApplication(repository, 'library', files);
    expect(await reopened.filterByTags([tag.id])).toEqual([imported.trackId]);
    const saved = await repository.load('library');
    expect(saved.status).toBe('found');
    if (saved.status === 'found') {
      expect(saved.snapshot.tracks[0].bpm).toBe(120);
      expect(saved.snapshot.tracks[0].tagIds).toContain(tag.id);
    }
  });

  it('signals a stale writer conflict and can reopen the latest saved state', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestFileStore();
    const first = new LibraryApplication(repository, 'library', files);
    const second = new LibraryApplication(repository, 'library', files);
    const imported = await first.importFile('song.mp3');
    const tag = await first.createTag('Dance', TagType.Dance);

    await second.filterByTags([]);
    await first.assignTagToTrack(imported.trackId, tag.id);
    await expect(second.setBpmFromTaps(imported.trackId, [0, 500, 1000])).rejects.toThrow();

    const reopened = new LibraryApplication(repository, 'library', files);
    expect(await reopened.filterByTags([tag.id])).toEqual([imported.trackId]);
  });
});
