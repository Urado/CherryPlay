import { describe, expect, it } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../fileStore';
import { InMemoryLibraryRepository } from '../repository';

class DelayedFileStore implements LibraryFileStore {
  async copyToLibrary(sourceFile: string, directory: string) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    return { status: 'copied' as const, fileRef: `${directory}/${sourceFile}` };
  }
}

describe('mixed concurrent application operations', () => {
  it('preserves both an import and a tag assignment when they overlap', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new DelayedFileStore();
    const app = new LibraryApplication(repository, 'library', files);
    const existing = await app.importFile('existing.mp3');
    const tag = await app.createTag('Dance', TagType.Dance);

    const [imported] = await Promise.all([
      app.importFile('new.mp3'),
      app.assignTagToTrack(existing.trackId, tag.id),
    ]);

    expect(imported.status).toBe('imported');
    expect(await app.filterByTags([tag.id])).toEqual([existing.trackId]);
    const saved = await repository.load('library');
    expect(saved.status).toBe('found');
    if (saved.status === 'found') {
      expect(saved.snapshot.tracks.map((track) => track.sourceRef)).toContain('new.mp3');
      expect(
        saved.snapshot.tracks.find((track) => track.id === existing.trackId)?.tagIds,
      ).toContain(tag.id);
    }
  });
});
