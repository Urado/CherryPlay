/** @jest-environment node */

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LibraryApplication } from '../../Domains/Library/application';
import { NodeLibraryFileStore } from '../../Domains/Library/fileStore';
import { InMemoryLibraryRepository } from '../../Domains/Library/repository';

test('import preview and apply compare library paths relative to the library root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cherryplay-import-paths-'));
  const library = join(root, 'library');
  const sources = join(root, 'sources');
  const catalog = join(library, 'library.json');
  const stored = join(library, 'nested', 'original.flac');
  const duplicate = join(sources, 'duplicate.flac');
  const different = join(sources, 'different.flac');

  try {
    await Promise.all([mkdir(join(library, 'nested'), { recursive: true }), mkdir(sources)]);
    await Promise.all([
      writeFile(stored, 'same content'),
      writeFile(duplicate, 'same content'),
      writeFile(different, 'other content'),
    ]);
    const store = new NodeLibraryFileStore();
    const repository = new InMemoryLibraryRepository();
    await repository.save(
      catalog,
      {
        tracks: [{ id: 'existing', fileRef: 'nested/original.flac', tagIds: [] }],
        tags: [],
        groups: [],
      },
      0,
    );
    const app = new LibraryApplication(repository, catalog, store);
    const plan = {
      tags: [],
      tracks: [
        { sourcePaths: [duplicate], contentHash: await store.contentHash(duplicate), tagNames: [] },
        { sourcePaths: [different], contentHash: await store.contentHash(different), tagNames: [] },
      ],
    };

    expect(await app.previewImportMatches(plan)).toEqual([
      { kind: 'content', trackId: 'existing' },
      null,
    ]);
    const result = await app.importFolder(plan);
    expect(result.failed).toEqual([]);
    expect(result.alreadyImported).toEqual([duplicate]);
    expect(result.imported).toEqual([duplicate, different]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
