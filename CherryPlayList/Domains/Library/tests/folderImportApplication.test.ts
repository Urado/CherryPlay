import { describe, expect, it } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryRepository, SaveResult } from '../contracts';
import type { LibraryFileStore } from '../fileStore';
import { buildFolderImportPlan } from '../folderImportPlan';
import { InMemoryLibraryRepository } from '../repository';

class TestLibraryFileStore implements LibraryFileStore {
  readonly copiedFiles: string[] = [];
  readonly removedFiles: string[] = [];
  sourceHashes = new Map<string, string>();
  copiedHashes = new Map<string, string>();

  contentHash(sourceFile: string) {
    const copiedHash = this.copiedHashes.get(sourceFile);
    if (copiedHash) return Promise.resolve(copiedHash);
    return Promise.resolve(
      this.sourceHashes.get(sourceFile) ??
        (sourceFile.endsWith('bad.mp3')
          ? 'bad'
          : sourceFile.endsWith('good.mp3')
            ? 'good'
            : 'same'),
    );
  }

  copyToLibrary(sourceFile: string, libraryDirectory: string) {
    this.copiedFiles.push(sourceFile);
    const fileRef = `${libraryDirectory}/${this.copiedFiles.length}.mp3`;
    const sourceHash =
      this.sourceHashes.get(sourceFile) ??
      (sourceFile.endsWith('bad.mp3') ? 'bad' : sourceFile.endsWith('good.mp3') ? 'good' : 'same');
    this.copiedHashes.set(fileRef, sourceHash);
    return Promise.resolve({
      status: 'copied' as const,
      fileRef,
    });
  }

  removeFromLibrary(fileRef: string) {
    this.removedFiles.push(fileRef);
    return Promise.resolve();
  }
}

describe('folder import application', () => {
  it('copies identical audio once, preserves folder tags, and applies shared tags', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestLibraryFileStore();
    const app = new LibraryApplication(repository, 'library', files);
    const plan = buildFolderImportPlan(
      'C:/Music',
      [
        { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
        {
          path: 'C:/Music/Favorites/song-copy.mp3',
          relativePath: 'Favorites/song-copy.mp3',
          contentHash: 'same',
        },
      ],
      ['Необработанные'],
    );

    const result = await app.importFolder(plan);
    const loaded = await repository.load('library');

    expect(result.imported).toHaveLength(2);
    expect(result.failed).toEqual([]);
    expect(files.copiedFiles).toEqual(['C:/Music/Tango/song.mp3']);
    if (loaded.status !== 'found') throw new Error('Expected saved library');
    expect(loaded.snapshot.tracks[0].sourceRef).toBe('C:/Music/Tango/song.mp3');
    expect(loaded.snapshot.tags.map((tag) => tag.name)).toEqual([
      'Music',
      'Tango',
      'Необработанные',
      'Favorites',
    ]);
    const assignedNames = loaded.snapshot.tracks[0].tagIds.map(
      (id) => loaded.snapshot.tags.find((tag) => tag.id === id)?.name,
    );
    expect(assignedNames).toEqual(['Music', 'Tango', 'Необработанные', 'Favorites']);
    expect(loaded.snapshot.tracks[0].sourceRefs).toEqual(['C:/Music/Favorites/song-copy.mp3']);
  });

  it('recognizes every duplicate source on repeat and does not restore manually removed tags', async () => {
    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new TestLibraryFileStore());
    const files = [
      { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'same',
      },
    ];
    const plan = buildFolderImportPlan('C:/Music', files);
    const first = await app.importFolder(plan);
    const loaded = await repository.load('library');
    if (loaded.status !== 'found') throw new Error('Expected saved library');
    const trackId = loaded.snapshot.tracks[0].id;
    const folderTagId = loaded.snapshot.tags.find((tag) => tag.name === 'Tango')?.id;
    if (!folderTagId) throw new Error('Expected folder tag');
    await app.removeTagFromTrack(trackId, folderTagId);

    const repeated = await app.importFolder(buildFolderImportPlan('C:/Music', files));
    const afterRepeat = await repository.load('library');

    expect(first.imported).toHaveLength(2);
    expect(repeated.imported).toEqual([]);
    expect(repeated.alreadyImported).toHaveLength(2);
    expect(repeated.failed).toEqual([]);
    if (afterRepeat.status !== 'found') throw new Error('Expected saved library');
    expect(afterRepeat.snapshot.tracks[0].id).toBe(trackId);
    expect(afterRepeat.snapshot.tracks[0].tagIds).not.toContain(folderTagId);
  });

  it('reads legacy tracks that store only a single sourceRef', async () => {
    const repository = new InMemoryLibraryRepository();
    await repository.save(
      'library',
      {
        tracks: [
          {
            id: 'legacy-track',
            fileRef: 'library/song.mp3',
            sourceRef: 'C:/Music/Tango/song.mp3',
            tagIds: [],
          },
        ],
        tags: [],
        groups: [],
      },
      0,
    );
    const files = new TestLibraryFileStore();
    const app = new LibraryApplication(repository, 'library', files);
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'same',
      },
    ]);

    const result = await app.importFolder(plan);
    const loaded = await repository.load('library');

    expect(result.imported).toEqual([]);
    expect(result.alreadyImported).toHaveLength(2);
    expect(files.copiedFiles).toEqual([]);
    expect(loaded).toMatchObject({
      status: 'found',
      snapshot: {
        tracks: [
          {
            id: 'legacy-track',
            sourceRef: 'C:/Music/Tango/song.mp3',
            sourceRefs: ['C:/Music/Favorites/song-copy.mp3'],
            tagIds: [],
          },
        ],
      },
    });
  });

  it('uses edited tag types and skips folder tags removed from the import plan', async () => {
    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new TestLibraryFileStore());
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
    ]);
    const tangoTag = plan.tags.find((tag) => tag.name === 'Tango');
    if (!tangoTag) throw new Error('Expected suggested folder tag');
    tangoTag.type = TagType.Dance;
    plan.tags = plan.tags.filter((tag) => tag.name !== 'Music');

    await app.importFolder(plan);
    const loaded = await repository.load('library');

    if (loaded.status !== 'found') throw new Error('Expected saved library');
    expect(loaded.snapshot.tags.find((tag) => tag.name === 'Tango')?.type).toBe(TagType.Dance);
    expect(loaded.snapshot.tracks[0].tagIds).toEqual([
      loaded.snapshot.tags.find((tag) => tag.name === 'Tango')?.id,
    ]);
  });

  it('reports copy failures while importing the remaining tracks', async () => {
    class PartlyFailingFileStore extends TestLibraryFileStore {
      async copyToLibrary(sourceFile: string, libraryDirectory: string) {
        if (sourceFile.endsWith('bad.mp3')) {
          return { status: 'error' as const, error: new Error('unreadable') };
        }
        return super.copyToLibrary(sourceFile, libraryDirectory);
      }
    }

    const repository = new InMemoryLibraryRepository();
    const app = new LibraryApplication(repository, 'library', new PartlyFailingFileStore());
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/bad.mp3', relativePath: 'bad.mp3', contentHash: 'bad' },
      { path: 'C:/Music/good.mp3', relativePath: 'good.mp3', contentHash: 'good' },
    ]);

    const result = await app.importFolder(plan);

    expect(result.imported).toEqual(['C:/Music/good.mp3']);
    expect(result.failed).toEqual([{ path: 'C:/Music/bad.mp3', error: 'unreadable' }]);
  });

  it('does not merge or copy a source that changed after preview', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = new TestLibraryFileStore();
    files.sourceHashes.set('C:/Music/Tango/song.mp3', 'changed');
    const app = new LibraryApplication(repository, 'library', files);
    const plan = buildFolderImportPlan('C:/Music', [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'preview-hash',
      },
      {
        path: 'C:/Music/Favorites/copy.mp3',
        relativePath: 'Favorites/copy.mp3',
        contentHash: 'preview-hash',
      },
    ]);

    const result = await app.importFolder(plan);

    expect(result.imported).toEqual([]);
    expect(result.failed.map(({ path }) => path)).toEqual([
      'C:/Music/Tango/song.mp3',
      'C:/Music/Favorites/copy.mp3',
    ]);
    expect(result.failed[0]?.error).toContain('Файл изменился');
    expect(files.copiedFiles).toEqual([]);
  });

  it('reports a copy error against every source in a duplicate group', async () => {
    class FailingFileStore extends TestLibraryFileStore {
      async copyToLibrary() {
        return { status: 'error' as const, error: new Error('copy failed') };
      }
    }
    const app = new LibraryApplication(
      new InMemoryLibraryRepository(),
      'library',
      new FailingFileStore(),
    );
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
      {
        path: 'C:/Music/Favorites/copy.mp3',
        relativePath: 'Favorites/copy.mp3',
        contentHash: 'same',
      },
    ]);

    const result = await app.importFolder(plan);

    expect(result.failed.map(({ path }) => path)).toEqual([
      'C:/Music/Tango/song.mp3',
      'C:/Music/Favorites/copy.mp3',
    ]);
  });

  it('removes copied files and leaves tags unsaved when catalog persistence fails', async () => {
    const repository = new InMemoryLibraryRepository();
    const failingRepository: LibraryRepository = {
      load: (catalogRef) => repository.load(catalogRef),
      save: (): Promise<SaveResult> =>
        Promise.resolve({
          status: 'error',
          error: new Error('disk full'),
        }),
    };
    const files = new TestLibraryFileStore();
    const app = new LibraryApplication(failingRepository, 'library', files);
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
    ]);

    await expect(app.importFolder(plan)).rejects.toThrow('Unable to save library: error');

    expect(files.removedFiles).toEqual(['./1.mp3']);
    expect(await repository.load('library')).toEqual({ status: 'not-found' });
  });
});
