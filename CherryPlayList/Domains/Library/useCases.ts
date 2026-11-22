import type { LibraryFileStore, LibraryRepository } from './contracts';
import type { FolderImportPlan } from './folderImportPlan';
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

  async importFolder(
    plan: FolderImportPlan,
    signal?: AbortSignal,
    onCommit?: () => void,
  ): Promise<{
    imported: string[];
    alreadyImported: string[];
    failed: Array<{ path: string; error: string }>;
  }> {
    return this.serialize(async () => {
      const library = await this.library();
      const before = library.snapshot();
      const revision = library.currentRevision;
      const copiedFileRefs: string[] = [];
      const imported: string[] = [];
      const alreadyImported: string[] = [];
      const failed: Array<{ path: string; error: string }> = [];
      const tagIds = new Map<string, string>();
      const tagTypes = new Map(
        plan.tags.map((tag) => [tag.name.trim().toLocaleLowerCase(), tag.type]),
      );
      const selectedTagNames = new Set(tagTypes.keys());
      const tracksByHash = new Map<string, string>();
      let indexedExistingTracks = false;

      const getTagId = (name: string): string => {
        const normalizedName = name.trim().toLocaleLowerCase();
        const cached = tagIds.get(normalizedName);
        if (cached) return cached;
        const existing = library
          .tags()
          .find((tag) => tag.name.toLocaleLowerCase() === normalizedName);
        const tag =
          existing ?? library.createTag(name, tagTypes.get(normalizedName) ?? TagType.Ordinary);
        tagIds.set(normalizedName, tag.id);
        return tag.id;
      };

      try {
        for (const plannedTrack of plan.tracks) {
          signal?.throwIfAborted();
          const sourceFile = plannedTrack.sourcePaths[0];
          if (!sourceFile) continue;
          const trackBefore = library.snapshot();
          let newlyCopiedFile: string | undefined;
          try {
            const existing = plannedTrack.sourcePaths
              .map((sourcePath) => library.trackBySourceRef(sourcePath))
              .find((track) => track !== undefined);
            let matchingTrackId: string | undefined;
            if (!existing && this.files.contentHash) {
              const currentHash = await this.files.contentHash(sourceFile, signal);
              signal?.throwIfAborted();
              if (currentHash !== plannedTrack.contentHash) {
                throw new Error('Файл изменился после сканирования. Пересканируйте папку.');
              }
              if (!indexedExistingTracks) {
                for (const track of before.tracks) {
                  const hash = await this.files.contentHash(track.fileRef, signal);
                  signal?.throwIfAborted();
                  if (!tracksByHash.has(hash)) tracksByHash.set(hash, track.id);
                }
                indexedExistingTracks = true;
              }
              matchingTrackId = tracksByHash.get(currentHash);
            }
            let trackId: string;
            if (existing) {
              trackId = existing.id;
              library.addSourceRefs(trackId, plannedTrack.sourcePaths);
              alreadyImported.push(...plannedTrack.sourcePaths);
            } else if (matchingTrackId) {
              trackId = matchingTrackId;
              library.addSourceRefs(trackId, plannedTrack.sourcePaths);
              alreadyImported.push(...plannedTrack.sourcePaths);
            } else {
              const copied = await this.files.copyToLibrary(
                sourceFile,
                this.audioDirectory,
                signal,
              );
              if (copied.status === 'error') throw copied.error;
              newlyCopiedFile = copied.fileRef;
              copiedFileRefs.push(copied.fileRef);
              signal?.throwIfAborted();
              if (this.files.contentHash) {
                const copiedHash = await this.files.contentHash(copied.fileRef, signal);
                signal?.throwIfAborted();
                if (copiedHash !== plannedTrack.contentHash) {
                  throw new Error('Файл изменился во время импорта. Пересканируйте папку.');
                }
              }
              const track = library.addTrack(
                { id: crypto.randomUUID(), fileRef: copied.fileRef },
                sourceFile,
                plannedTrack.sourcePaths,
              );
              trackId = track.id;
            }
            if (!existing) {
              for (const tagName of plannedTrack.tagNames) {
                if (!selectedTagNames.has(tagName.trim().toLocaleLowerCase())) continue;
                library.assignTag(trackId, getTagId(tagName));
              }
            }
            if (!existing) imported.push(...plannedTrack.sourcePaths);
          } catch (error) {
            if (signal?.aborted) throw error;
            library.restore(trackBefore, revision);
            tagIds.clear();
            if (newlyCopiedFile) {
              copiedFileRefs.splice(copiedFileRefs.indexOf(newlyCopiedFile), 1);
              await this.files.removeFromLibrary?.(newlyCopiedFile).catch(() => undefined);
            }
            const message = error instanceof Error ? error.message : String(error);
            failed.push(...plannedTrack.sourcePaths.map((path) => ({ path, error: message })));
          }
        }
        signal?.throwIfAborted();
        if (imported.length > 0 || alreadyImported.length > 0) {
          onCommit?.();
          await library.save();
        }
        return { imported, alreadyImported, failed };
      } catch (error) {
        library.restore(before, revision);
        for (const fileRef of copiedFileRefs) {
          await this.files.removeFromLibrary?.(fileRef).catch(() => undefined);
        }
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
