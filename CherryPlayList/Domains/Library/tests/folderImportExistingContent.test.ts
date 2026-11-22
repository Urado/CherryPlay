import { expect, it } from 'vitest';

import { LibraryApplication } from '../application';
import { buildFolderImportPlan } from '../folderImportPlan';
import { InMemoryLibraryRepository } from '../repository';

it('matches a new source against existing audio, assigns tags once and remembers the source', async () => {
  const repository = new InMemoryLibraryRepository();
  await repository.save('library', {
    tracks: [{ id: 'old', fileRef: 'library/old.mp3', sourceRef: 'old-source', tagIds: [] }],
    tags: [], groups: [],
  }, 0);
  const copies: string[] = [];
  const app = new LibraryApplication(repository, 'library', {
    contentHash: async () => 'same',
    copyToLibrary: async (path) => {
      copies.push(path);
      return { status: 'copied', fileRef: 'library/new.mp3' };
    },
  });
  const plan = buildFolderImportPlan('C:/Music', [
    { path: 'C:/Music/Tango/song.mp3', relativePath: 'Tango/song.mp3', contentHash: 'same' },
  ], ['Необработанные']);
  await app.importFolder(plan);
  const first = await repository.load('library');
  if (first.status !== 'found') throw new Error('Missing catalog');
  expect(first.snapshot.tracks).toHaveLength(1);
  expect(copies).toEqual([]);
  expect(first.snapshot.tracks[0].sourceRefs).toContain('C:/Music/Tango/song.mp3');
  expect(first.snapshot.tags.map((tag) => tag.name)).toEqual(['Music', 'Tango', 'Необработанные']);
  const tag = first.snapshot.tags.find((item) => item.name === 'Tango');
  if (!tag) throw new Error('Missing tag');
  await app.removeTagFromTrack('old', tag.id);
  await app.importFolder(plan);
  const second = await repository.load('library');
  if (second.status !== 'found') throw new Error('Missing catalog');
  expect(second.snapshot.tracks[0].tagIds).not.toContain(tag.id);
});
