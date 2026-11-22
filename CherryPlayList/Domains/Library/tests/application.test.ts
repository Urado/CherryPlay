import { describe, expect, it } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../fileStore';
import { InMemoryLibraryRepository } from '../repository';

class TestLibraryFileStore implements LibraryFileStore {
  readonly copiedFiles: Array<{ sourceFile: string; libraryDirectory: string; fileRef: string }> =
    [];

  copyToLibrary(sourceFile: string, libraryDirectory: string) {
    const name = sourceFile.split(/[\\/]/).at(-1) ?? sourceFile;
    const fileRef = `${libraryDirectory}/${name}`;
    this.copiedFiles.push({ sourceFile, libraryDirectory, fileRef });
    return Promise.resolve({ status: 'copied' as const, fileRef });
  }
}

describe('LibraryApplication', () => {
  it('imports one file and treats repeating the same file as already imported', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestLibraryFileStore();
    const app = new LibraryApplication(repository, 'library', files);

    const first = await app.importFile('song.mp3');
    const repeated = await app.importFile('song.mp3');

    expect(first.status).toBe('imported');
    expect(repeated.status).toBe('already-imported');
    expect(files.copiedFiles).toHaveLength(1);
    expect(files.copiedFiles[0]).toMatchObject({ sourceFile: 'song.mp3', libraryDirectory: '.' });
    const loaded = await repository.load('library');
    expect(loaded).toMatchObject({
      status: 'found',
      snapshot: { tracks: [{ fileRef: './song.mp3' }] },
    });
  });

  it('creates typed tags, assigns to a track or all group tracks, and filters with AND', async () => {
    const app = new LibraryApplication(
      new InMemoryLibraryRepository(),
      'library',
      new TestLibraryFileStore(),
    );
    const a = await app.importFile('a.mp3');
    const b = await app.importFile('b.flac');
    const c = await app.importFile('c.mp3');
    const style = await app.createTag('Waltz', TagType.Dance);
    const mood = await app.createTag('Warm', TagType.Ordinary);
    expect(style.type).toBe(TagType.Dance);
    expect(mood.type).toBe(TagType.Ordinary);
    const group = await app.createTrackGroup([a.trackId, b.trackId]);

    await app.assignTagToGroup(group.id, style.id);
    await app.assignTagToTrack(a.trackId, mood.id);

    expect(await app.filterByTags([style.id, mood.id])).toEqual([a.trackId]);
    expect(await app.filterByTags([style.id])).toEqual([a.trackId, b.trackId]);
    expect(await app.filterByTags([])).toEqual([a.trackId, b.trackId, c.trackId]);
    expect(await app.filterByTags([style.id, mood.id])).not.toContain(b.trackId);
  });

  it('sets a track BPM from tapped timestamps and persists it', async () => {
    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new TestLibraryFileStore());
    const { trackId } = await app.importFile('song.mp3');

    expect(await app.setBpmFromTaps(trackId, [0, 500, 1000])).toBe(120);
    const loaded = await repository.load('library');
    expect(loaded).toMatchObject({
      status: 'found',
      snapshot: { tracks: [{ id: trackId, bpm: 120 }] },
    });
  });
});
