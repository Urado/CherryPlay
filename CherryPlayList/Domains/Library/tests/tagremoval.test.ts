import { describe, expect, it } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryFileStore } from '../contracts';
import { InMemoryLibraryRepository } from '../repository';

class TestLibraryFileStore implements LibraryFileStore {
  copyToLibrary(sourceFile: string, libraryDirectory: string) {
    return Promise.resolve({
      status: 'copied' as const,
      fileRef: `${libraryDirectory}/${sourceFile.split(/[\\/]/).at(-1) ?? sourceFile}`,
    });
  }
}

const removalApi = (application: LibraryApplication) =>
  application as unknown as {
    removeTagFromTrack?: (trackId: string, tagId: string) => Promise<void>;
    removeTagFromGroup?: (groupId: string, tagId: string) => Promise<void>;
  };

describe('Library tag removal', () => {
  it('removes a tag assignment from one track and keeps the tag in the catalog', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(repository, 'library', new TestLibraryFileStore());
    const first = await application.importFile('first.mp3');
    const second = await application.importFile('second.mp3');
    const tag = await application.createTag('Swing', TagType.Dance);
    await application.assignTagToTrack(first.trackId, tag.id);
    await application.assignTagToTrack(second.trackId, tag.id);

    const removeTagFromTrack = removalApi(application).removeTagFromTrack;
    expect(removeTagFromTrack).toBeTypeOf('function');
    if (!removeTagFromTrack) throw new Error('Track tag removal is unavailable');
    await removeTagFromTrack.call(application, first.trackId, tag.id);

    expect(await application.filterByTags([tag.id])).toEqual([second.trackId]);
    const saved = await repository.load('library');
    expect(saved).toMatchObject({
      status: 'found',
      snapshot: { tags: [{ id: tag.id, name: 'Swing' }] },
    });
  });

  it('removes a shared tag from every group member and leaves other tracks unchanged', async () => {
    const application = new LibraryApplication(
      new InMemoryLibraryRepository(),
      'library',
      new TestLibraryFileStore(),
    );
    const first = await application.importFile('first.mp3');
    const second = await application.importFile('second.mp3');
    const outside = await application.importFile('outside.mp3');
    const tag = await application.createTag('Warm', TagType.Ordinary);
    const group = await application.createTrackGroup([first.trackId, second.trackId]);
    await application.assignTagToGroup(group.id, tag.id);
    await application.assignTagToTrack(outside.trackId, tag.id);

    const removeTagFromGroup = removalApi(application).removeTagFromGroup;
    expect(removeTagFromGroup).toBeTypeOf('function');
    if (!removeTagFromGroup) throw new Error('Group tag removal is unavailable');
    await removeTagFromGroup.call(application, group.id, tag.id);

    expect(await application.filterByTags([tag.id])).toEqual([outside.trackId]);
    expect(await application.commonTagIds(group.id)).toEqual([]);
  });
});
