/** @jest-environment node */

import { LibraryApplication } from '../../Domains/Library/application';
import type { LibraryFileStore } from '../../Domains/Library/contracts';
import { buildFolderImportPlan } from '../../Domains/Library/folderImportPlan';
import { InMemoryLibraryRepository } from '../../Domains/Library/repository';

class ImportOutcomeFileStore implements LibraryFileStore {
  private nextFileId = 0;
  private readonly hashes = new Map<string, string>();
  failBadCopies = true;

  contentHash(filePath: string): Promise<string> {
    return Promise.resolve(this.hashes.get(filePath) ?? this.sourceHash(filePath));
  }

  copyToLibrary(sourceFile: string, libraryDirectory: string) {
    if (this.failBadCopies && sourceFile.endsWith('/bad.mp3')) {
      return Promise.resolve({ status: 'error' as const, error: new Error('copy failed') });
    }
    this.nextFileId += 1;
    const fileRef = `${libraryDirectory}/${this.nextFileId}.mp3`;
    this.hashes.set(fileRef, this.sourceHash(sourceFile));
    return Promise.resolve({ status: 'copied' as const, fileRef });
  }

  removeFromLibrary(): Promise<void> {
    return Promise.resolve();
  }

  private sourceHash(filePath: string): string {
    const fileName = filePath.slice(filePath.lastIndexOf('/') + 1);
    return fileName.endsWith('.mp3') ? fileName.slice(0, -4) : 'unknown';
  }
}

describe('folder import outcomes', () => {
  it('counts distinct record outcomes and failed source paths across duplicate files', async () => {
    const repository = new InMemoryLibraryRepository();
    const fileStore = new ImportOutcomeFileStore();
    const application = new LibraryApplication(repository, 'C:/Music/library.json', fileStore);
    const initialFiles = [
      {
        path: 'C:/Music/Artist/known.mp3',
        relativePath: 'Artist/known.mp3',
        contentHash: 'known',
      },
      {
        path: 'C:/Music/Artist/unchanged.mp3',
        relativePath: 'Artist/unchanged.mp3',
        contentHash: 'unchanged',
      },
    ];
    const initialImport = await application.importFolder(
      buildFolderImportPlan('C:/Music', initialFiles),
    );
    expect(initialImport.failed).toEqual([]);

    const nextPlan = buildFolderImportPlan('C:/Music', [
      {
        path: 'C:/Music/Artist/known.mp3',
        relativePath: 'Artist/known.mp3',
        contentHash: 'known',
      },
      {
        path: 'C:/Music/Imports/known-copy.mp3',
        relativePath: 'Imports/known-copy.mp3',
        contentHash: 'known',
      },
      {
        path: 'C:/Music/Imports/known-copy-2.mp3',
        relativePath: 'Imports/known-copy-2.mp3',
        contentHash: 'known',
      },
      {
        path: 'C:/Music/Artist/unchanged.mp3',
        relativePath: 'Artist/unchanged.mp3',
        contentHash: 'unchanged',
      },
      {
        path: 'C:/Music/New/new-track.mp3',
        relativePath: 'New/new-track.mp3',
        contentHash: 'new-track',
      },
      {
        path: 'C:/Music/Failed/bad.mp3',
        relativePath: 'Failed/bad.mp3',
        contentHash: 'bad',
      },
      {
        path: 'C:/Music/Failed/bad-copy.mp3',
        relativePath: 'Failed/bad-copy.mp3',
        contentHash: 'bad',
      },
    ]);

    const result = await application.importFolder(nextPlan);

    expect(result.summary).toEqual({
      newRecords: 1,
      updatedRecords: 1,
      unchangedRecords: 1,
      failedSourcePaths: 2,
    });
    expect(result.outcomes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'new', sourcePaths: ['C:/Music/New/new-track.mp3'] }),
        expect.objectContaining({
          status: 'updated',
          sourcePaths: [
            'C:/Music/Artist/known.mp3',
            'C:/Music/Imports/known-copy.mp3',
            'C:/Music/Imports/known-copy-2.mp3',
          ],
        }),
        expect.objectContaining({
          status: 'unchanged',
          sourcePaths: ['C:/Music/Artist/unchanged.mp3'],
        }),
      ]),
    );
    expect(result.failed.map(({ path }) => path)).toEqual([
      'C:/Music/Failed/bad.mp3',
      'C:/Music/Failed/bad-copy.mp3',
    ]);

    fileStore.failBadCopies = false;
    const retry = await application.importFolder(
      buildFolderImportPlan('C:/Music', [
        {
          path: 'C:/Music/Failed/bad.mp3',
          relativePath: 'Failed/bad.mp3',
          contentHash: 'bad',
        },
        {
          path: 'C:/Music/Failed/bad-copy.mp3',
          relativePath: 'Failed/bad-copy.mp3',
          contentHash: 'bad',
        },
      ]),
    );

    expect(retry.summary).toEqual({
      newRecords: 1,
      updatedRecords: 0,
      unchangedRecords: 0,
      failedSourcePaths: 0,
    });
    expect(retry.failed).toEqual([]);

    const saved = await repository.load('C:/Music/library.json');
    expect(saved.status).toBe('found');
    if (saved.status !== 'found') throw new Error('Expected saved library');
    expect(saved.snapshot.tracks).toHaveLength(4);
    const knownTrack = saved.snapshot.tracks.find(
      (track) => track.sourceRef === 'C:/Music/Artist/known.mp3',
    );
    expect(knownTrack?.sourceRefs).toEqual([
      'C:/Music/Imports/known-copy.mp3',
      'C:/Music/Imports/known-copy-2.mp3',
    ]);
  });
});
