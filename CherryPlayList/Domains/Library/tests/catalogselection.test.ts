import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../fileStore';
import { FileLibraryRepository, InMemoryLibraryRepository } from '../repository';

const copyingStore = (fileRef: string): LibraryFileStore => ({
  copyToLibrary: (_sourceFile, libraryDirectory) =>
    Promise.resolve({
      status: 'copied',
      fileRef: join(libraryDirectory, fileRef),
    }),
});

describe('selected library catalog', () => {
  it('keeps two application instances with different catalog references independent', async () => {
    const repository = new InMemoryLibraryRepository();
    const first = new LibraryApplication(
      repository,
      'first/catalog.json',
      copyingStore('first.mp3'),
    );
    const second = new LibraryApplication(
      repository,
      'second/catalog.json',
      copyingStore('second.mp3'),
    );

    await first.importFile('source/first.mp3');
    await second.importFile('source/second.mp3');

    expect(await repository.load('first/catalog.json')).toMatchObject({
      status: 'found',
      snapshot: { tracks: [{ fileRef: join('first', 'first.mp3') }] },
    });
    expect(await repository.load('second/catalog.json')).toMatchObject({
      status: 'found',
      snapshot: { tracks: [{ fileRef: join('second', 'second.mp3') }] },
    });
  });

  it('copies an imported file into the selected library directory and persists its copied reference', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'library-selection-'));
    const catalogPath = join(directory, 'nested', 'catalog.json');
    const sourceDirectory = join(directory, 'source');
    const sourcePath = join(sourceDirectory, 'song.mp3');
    // Both paths are created under the temporary directory allocated above.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    await mkdir(sourceDirectory, { recursive: true });
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    await writeFile(sourcePath, 'audio');

    try {
      const application = new LibraryApplication(new FileLibraryRepository(), catalogPath);
      await application.importFile(sourcePath);
      // This path is created under the temporary directory allocated above.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const persisted: unknown = JSON.parse(await readFile(catalogPath, 'utf8'));
      if (
        !persisted ||
        typeof persisted !== 'object' ||
        !('snapshot' in persisted) ||
        !persisted.snapshot ||
        typeof persisted.snapshot !== 'object' ||
        !('tracks' in persisted.snapshot) ||
        !Array.isArray(persisted.snapshot.tracks) ||
        (persisted.snapshot.tracks as unknown[]).length !== 1
      ) {
        throw new Error('Expected one persisted track');
      }
      const [track] = persisted.snapshot.tracks as unknown[];
      if (
        !track ||
        typeof track !== 'object' ||
        !('fileRef' in track) ||
        typeof track.fileRef !== 'string'
      ) {
        throw new Error('Expected a persisted file reference');
      }
      expect(persisted.snapshot.tracks).toHaveLength(1);
      expect(track.fileRef).toBe(join(dirname(catalogPath), 'song.mp3'));
      // The file reference was read from the validated temporary catalog above.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      expect(await readFile(track.fileRef, 'utf8')).toBe('audio');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
