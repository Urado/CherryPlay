import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CopyResult, LibraryFileStore } from '../contracts';
import { LibraryApplication } from '../application';
import { buildFolderImportPlan } from '../folderImportPlan';
import { InMemoryLibraryRepository } from '../repository';
import { scanFolderForAudio } from '../../../electron/ipc/libraryFolderScan';

const abortError = () => new DOMException('The operation was aborted', 'AbortError');

describe('folder import cancellation', () => {
  it('rolls back catalog changes and removes copied audio when cancelled during copy', async () => {
    let resolveCopy!: (result: CopyResult) => void;
    let copyStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      copyStarted = resolve;
    });
    const removedFiles: string[] = [];
    const files: LibraryFileStore = {
      contentHash: async () => 'content',
      copyToLibrary: () => {
        copyStarted();
        return new Promise((resolve) => {
          resolveCopy = resolve;
        });
      },
      removeFromLibrary: async (fileRef) => {
        removedFiles.push(fileRef);
      },
    };
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(repository, 'library', files);
    const plan = buildFolderImportPlan('C:/Music', [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'content',
      },
    ]);
    const controller = new AbortController();
    const importing = application.importFolder(plan, controller.signal);

    await started;
    controller.abort();
    resolveCopy({ status: 'copied', fileRef: 'library/song.mp3' });

    await expect(importing).rejects.toMatchObject({ name: 'AbortError' });
    expect(removedFiles).toEqual(['library/song.mp3']);
    expect(await repository.load('library')).toEqual({ status: 'not-found' });
  });

  it('stops scanning when the signal is aborted and returns no partial preview', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cherry-library-scan-'));
    try {
      await writeFile(join(root, 'track.mp3'), 'audio bytes');
      const controller = new AbortController();
      const progress: Array<{ processed: number; total: number; currentPath: string }> = [];

      controller.abort();
      await expect(
        scanFolderForAudio(
          root,
          (update) => {
            progress.push(update);
          },
          controller.signal,
        ),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(progress).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
