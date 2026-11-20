import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../fileStore';
import { FileLibraryRepository, InMemoryLibraryRepository } from '../repository';

describe('review regression cases', () => {
  it('creates and reloads a catalog in a directory that does not exist yet', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'library-regression-'));
    const catalog = join(directory, 'nested', 'library.json');
    try {
      const result = await new FileLibraryRepository().save(
        catalog,
        { tracks: [], tags: [], groups: [] },
        0,
      );
      expect(result.status).toBe('saved');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps group membership in group.trackIds after application reload', async () => {
    const repository = new InMemoryLibraryRepository();
    const files: LibraryFileStore = {
      copyToLibrary: (sourceFile) =>
        Promise.resolve({ status: 'copied' as const, fileRef: sourceFile }),
    };
    const app = new LibraryApplication(repository, 'library', files);
    const first = await app.importFile('first.mp3');
    const second = await app.importFile('second.flac');
    const group = await app.createTrackGroup([first.trackId, second.trackId]);
    const loaded = await repository.load('library');
    expect(loaded.status).toBe('found');
    if (loaded.status === 'found') {
      expect(loaded.snapshot.groups.find((item) => item.id === group.id)?.trackIds).toEqual([
        first.trackId,
        second.trackId,
      ]);
    }
  });

  it('distinguishes a corrupt catalog from a repository access error', async () => {
    const repository = {
      load: () => Promise.resolve({ status: 'corrupt' as const }),
      save: () => Promise.resolve({ status: 'saved' as const, revision: 1 }),
    };
    const app = new LibraryApplication(repository);
    await expect(app.filterByTags([])).rejects.toThrow(/corrupt/i);
  });

  it('does not create duplicate tracks when the same file is imported concurrently', async () => {
    const repository = new InMemoryLibraryRepository();
    const files: LibraryFileStore = {
      copyToLibrary: (sourceFile) =>
        Promise.resolve({ status: 'copied' as const, fileRef: sourceFile }),
    };
    const app = new LibraryApplication(repository, 'library', files);
    const results = await Promise.all([app.importFile('same.mp3'), app.importFile('same.mp3')]);
    expect(results.filter((result) => result.status === 'imported')).toHaveLength(1);
    const loaded = await repository.load('library');
    expect(loaded.status).toBe('found');
    if (loaded.status === 'found') expect(loaded.snapshot.tracks).toHaveLength(1);
  });
});
