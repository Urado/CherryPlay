import type { LibraryFileStore, LibraryRepository } from './contracts';
import { Library } from './library';

import { TagType, tapTempo } from '.';

export class LibraryUseCases {
  private opened?: Promise<Library>;
  private operationLock: Promise<void> = Promise.resolve();

  constructor(
    private readonly repository: LibraryRepository,
    private readonly catalogRef: string,
    private readonly audioDirectory: string,
    private readonly files: LibraryFileStore,
  ) {}

  private library(): Promise<Library> {
    this.opened ??= Library.open(this.repository, this.catalogRef);
    return this.opened;
  }

  private async mutate<T>(action: (library: Library) => T | Promise<T>): Promise<T> {
    return this.serialize(async () => {
      const library = await this.library();
      const before = library.snapshot();
      const revision = library.currentRevision;
      try {
        const value = await action(library);
        await library.save();
        return value;
      } catch (error) {
        library.restore(before, revision);
        throw error;
      }
    });
  }

  private async serialize<T>(action: () => Promise<T>): Promise<T> {
    const previous = this.operationLock;
    let release!: () => void;
    this.operationLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await action();
    } finally {
      release();
    }
  }

  async importFile(
    fileRef: string,
  ): Promise<{ status: 'imported' | 'already-imported'; trackId: string }> {
    return this.serialize(async () => {
      const library = await this.library();
      const existing = library.trackBySourceRef(fileRef);
      if (existing) return { status: 'already-imported', trackId: existing.id };
      const copied = await this.files.copyToLibrary(fileRef, this.audioDirectory);
      if (copied.status === 'error') throw copied.error;
      const before = library.snapshot();
      const revision = library.currentRevision;
      try {
        const track = library.addTrack(
          { id: crypto.randomUUID(), fileRef: copied.fileRef },
          fileRef,
        );
        await library.save();
        return { status: 'imported', trackId: track.id };
      } catch (error) {
        library.restore(before, revision);
        await this.files.removeFromLibrary?.(copied.fileRef).catch(() => undefined);
        throw error;
      }
    });
  }

  async createTag(name: string, type: TagType) {
    return this.mutate((library) => library.createTag(name, type));
  }

  async createTrackGroup(trackIds: string[]) {
    return this.mutate((library) => library.createTrackGroup(trackIds));
  }

  async assignTagToTrack(trackId: string, tagId: string): Promise<void> {
    await this.mutate((library) => library.assignTag(trackId, tagId));
  }

  async removeTagFromTrack(trackId: string, tagId: string): Promise<void> {
    await this.mutate((library) => library.removeTag(trackId, tagId));
  }

  async assignTagToGroup(
    groupId: string,
    tagId: string,
    selectedTrackIds?: string[],
  ): Promise<void> {
    await this.mutate((library) => library.assignTagToGroup(groupId, tagId, selectedTrackIds));
  }

  async removeTagFromGroup(groupId: string, tagId: string): Promise<void> {
    await this.mutate((library) => library.removeTagFromGroup(groupId, tagId));
  }

  async commonTagIds(groupId: string): Promise<string[]> {
    return (await this.library()).commonTagIds(groupId);
  }

  async filterByTags(tagIds: string[]): Promise<string[]> {
    return (await this.library()).filterByAllTags(tagIds).map((track) => track.id);
  }

  async setBpmFromTaps(trackId: string, timestamps: number[]): Promise<number | undefined> {
    const bpm = tapTempo(timestamps);
    if (bpm === undefined) return undefined;
    await this.mutate((library) => library.setBpm(trackId, bpm));
    return bpm;
  }
}
