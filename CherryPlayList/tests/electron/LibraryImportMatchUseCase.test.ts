/** @jest-environment node */

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { TagType } from '../../Domains/Library';
import { LibraryApplication } from '../../Domains/Library/application';
import type { LibrarySnapshot } from '../../Domains/Library/contracts';
import { NodeLibraryFileStore } from '../../Domains/Library/fileStore';
import type { FolderImportPlan } from '../../Domains/Library/folderImportPlan';
import { InMemoryLibraryRepository } from '../../Domains/Library/repository';

const createWave = (sample: number): Buffer => {
  const wave = Buffer.alloc(45);
  wave.write('RIFF', 0);
  wave.writeUInt32LE(37, 4);
  wave.write('WAVE', 8);
  wave.write('fmt ', 12);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(8000, 28);
  wave.writeUInt16LE(1, 32);
  wave.writeUInt16LE(8, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(1, 40);
  wave[44] = sample;
  return wave;
};

describe('library import matching against stored files', () => {
  test('preview and apply prefer exact sources over content matches and apply tags to hash matches', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'cherryplay-library-match-'));
    const sourceDirectory = join(tempRoot, 'sources');
    const storedDirectory = join(tempRoot, 'stored');
    const libraryDirectory = join(tempRoot, 'library');
    const catalogRef = join(libraryDirectory, 'library.json');
    await Promise.all([
      mkdir(sourceDirectory, { recursive: true }),
      mkdir(storedDirectory, { recursive: true }),
      mkdir(libraryDirectory, { recursive: true }),
    ]);

    try {
      const exactSourcePath = join(sourceDirectory, 'exact-source.wav');
      const contentSourcePath = join(sourceDirectory, 'content-match.wav');
      const newSourcePath = join(sourceDirectory, 'new-track.wav');
      const exactMatchedStoredPath = join(storedDirectory, 'exact-match-target.wav');
      const contentMatchedStoredPath = join(storedDirectory, 'content-match-target.wav');
      const exactBytes = createWave(32);
      const contentBytes = createWave(128);
      const newBytes = createWave(224);
      const fileStore = new NodeLibraryFileStore();

      await Promise.all([
        writeFile(exactSourcePath, exactBytes),
        writeFile(contentSourcePath, contentBytes),
        writeFile(newSourcePath, newBytes),
        writeFile(exactMatchedStoredPath, createWave(255)),
        writeFile(contentMatchedStoredPath, contentBytes),
      ]);

      const repository = new InMemoryLibraryRepository();
      const snapshot: LibrarySnapshot = {
        tracks: [
          {
            id: 'exact-source-track',
            fileRef: exactMatchedStoredPath,
            sourceRef: exactSourcePath,
            tagIds: ['source-tag'],
          },
          {
            id: 'content-match-track',
            fileRef: contentMatchedStoredPath,
            sourceRef: join(sourceDirectory, 'previous-content-source.wav'),
            tagIds: ['saved-tag'],
          },
        ],
        tags: [
          { id: 'source-tag', name: 'SourceTag', type: TagType.Ordinary },
          { id: 'saved-tag', name: 'SavedTag', type: TagType.Ordinary },
        ],
        groups: [],
      };
      const saved = await repository.save(catalogRef, snapshot, 0);
      expect(saved.status).toBe('saved');

      const app = new LibraryApplication(repository, catalogRef, fileStore);
      const exactHash = await fileStore.contentHash(exactSourcePath);
      const contentHash = await fileStore.contentHash(contentSourcePath);
      const newHash = await fileStore.contentHash(newSourcePath);
      const plan: FolderImportPlan = {
        tags: [{ name: 'ProposedTag', type: TagType.Ordinary }],
        tracks: [
          {
            sourcePaths: [exactSourcePath],
            contentHash: exactHash,
            tagNames: ['ProposedTag'],
          },
          {
            sourcePaths: [contentSourcePath],
            contentHash,
            tagNames: ['ProposedTag'],
          },
          {
            sourcePaths: [newSourcePath],
            contentHash: newHash,
            tagNames: ['ProposedTag'],
          },
        ],
      };
      const matches = await app.previewImportMatches(plan);
      expect(matches).toEqual([
        { kind: 'source', trackId: 'exact-source-track' },
        { kind: 'content', trackId: 'content-match-track' },
        null,
      ]);

      const result = await app.importFolder(plan);
      const loaded = await repository.load(catalogRef);
      expect(result.failed).toEqual([]);
      expect(result.alreadyImported).toEqual([exactSourcePath, contentSourcePath]);
      expect(result.imported).toEqual([contentSourcePath, newSourcePath]);
      if (loaded.status !== 'found') throw new Error('Expected saved library');

      const tagNamesByTrackId = new Map(
        loaded.snapshot.tracks.map((track) => [
          track.id,
          track.tagIds.map((id) => loaded.snapshot.tags.find((tag) => tag.id === id)?.name),
        ]),
      );
      expect(tagNamesByTrackId.get('exact-source-track')).toEqual(['SourceTag']);
      expect(tagNamesByTrackId.get('content-match-track')).toEqual(['SavedTag', 'ProposedTag']);
      const newTrack = loaded.snapshot.tracks.find(
        (track) => track.sourceRef === newSourcePath || track.sourceRefs?.includes(newSourcePath),
      );
      expect(newTrack).toBeDefined();
      expect(
        newTrack?.tagIds.map((id) => loaded.snapshot.tags.find((tag) => tag.id === id)?.name),
      ).toEqual(['ProposedTag']);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
