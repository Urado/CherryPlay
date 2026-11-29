import { basename, isAbsolute, relative, resolve, sep } from 'node:path';

import type { LibraryFileStore, LibraryRepository, LibrarySnapshot } from './contracts';
import type { FolderImportPlan } from './folderImportPlan';
import { Library } from './library';
import type { LibraryScanChange, LibraryScanFile, LibraryScanPlan } from './libraryScanPlan';

import { TagType, tapTempo } from '.';

export interface LibraryImportTrackMatch {
  kind: 'source' | 'content';
  trackId: string;
}

const applyProposedTempo = (
  library: Library,
  trackId: string,
  candidates: Array<{ bpm: number; timeSignature: string; tpm?: number }> | undefined,
): void => {
  const candidate = candidates?.[0];
  const track = library.tracks().find((item) => item.id === trackId);
  if (!candidate || !track || track.bpm !== undefined) return;
  library.setTempoCandidates(trackId, candidates);
  library.setBpm(trackId, candidate.bpm);
  if (track.timeSignature === undefined) library.setTimeSignature(trackId, candidate.timeSignature);
  const matching = track.timeSignature
    ? candidates.find(
        (item) =>
          item.bpm === candidate.bpm &&
          item.timeSignature === track.timeSignature &&
          item.tpm !== undefined,
      )
    : candidate;
  if (matching?.tpm !== undefined) library.setTpm(trackId, matching.tpm);
};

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

  async previewLibraryScan(files: LibraryScanFile[]): Promise<LibraryScanPlan> {
    const library = await this.library();
    const tracks = library.snapshot().tracks;
    const pathOwners = new Map<string, (typeof tracks)[number]>();
    const hashes = new Map<string, (typeof tracks)[number]>();
    const rootPath = resolve(this.audioDirectory);
    const normalize = (value: string) => value.replace(/[\\\\/]+/g, '/').toLocaleLowerCase();
    const relativeToRoot = (value: string): string => {
      const resolved = resolve(rootPath, value);
      const rootRelative = relative(rootPath, resolved);
      if (
        !rootRelative ||
        rootRelative === '..' ||
        rootRelative.startsWith(`..${sep}`) ||
        isAbsolute(rootRelative)
      )
        throw new Error('Scanned file path must stay inside the selected library folder');
      return rootRelative;
    };
    for (const track of tracks) {
      for (const fileRef of track.fileRefs ?? [track.fileRef]) {
        pathOwners.set(normalize(fileRef), track);
        if (isAbsolute(fileRef)) {
          const legacyRelative = relative(resolve(this.audioDirectory), resolve(fileRef));
          if (!legacyRelative.startsWith('..')) pathOwners.set(normalize(legacyRelative), track);
        }
      }
      if (track.contentHash && !hashes.has(track.contentHash)) hashes.set(track.contentHash, track);
    }
    const grouped = new Map<string, LibraryScanFile[]>();
    const changes: LibraryScanChange[] = [];
    const tagTypes = new Map(library.tags().map((tag) => [tag.name.toLocaleLowerCase(), tag.type]));
    const suggestions = new Map<string, { name: string; type: string }>();
    const rootName = basename(resolve(this.audioDirectory));
    const folderNames = (file: LibraryScanFile): string[] => {
      const segments = file.relativePath.split(/[\\\\/]+/).filter(Boolean);
      return [rootName, ...segments.slice(0, -1)];
    };
    const addSuggestions = (
      change: LibraryScanChange,
      sources: LibraryScanFile[],
      includeRoot = true,
    ) => {
      const names = sources.flatMap((source) => {
        const folders = folderNames(source);
        return includeRoot ? folders : folders.slice(1);
      });
      const uniqueNames = new Map<string, string>();
      for (const name of names) {
        const key = name.trim().toLocaleLowerCase();
        if (!uniqueNames.has(key)) uniqueNames.set(key, name);
      }
      for (const name of uniqueNames.values()) {
        const key = name.trim().toLocaleLowerCase();
        if (!key) continue;
        const type = tagTypes.get(key) ?? TagType.Ordinary;
        if (!suggestions.has(key)) suggestions.set(key, { name, type });
        if (!change.tagNames.includes(name)) change.tagNames.push(name);
      }
    };
    for (const file of files) {
      if (!file.relativePath.trim() || !file.contentHash.trim())
        throw new Error('Scanned file path and content hash are required');
      if (isAbsolute(file.relativePath))
        throw new Error('Scanned relative path must be relative to the selected library folder');
      const relativePath = relativeToRoot(file.relativePath.replace(/[\\\\/]+/g, sep)).replace(
        /[\\\\]+/g,
        '/',
      );
      const suppliedPath = isAbsolute(file.path) ? file.path : resolve(rootPath, file.path);
      const suppliedRelativePath = relativeToRoot(suppliedPath);
      if (normalize(suppliedRelativePath) !== normalize(relativePath))
        throw new Error('Scanned absolute and relative paths do not match');
      const owner = pathOwners.get(normalize(relativePath));
      if (owner) {
        if (owner.contentHash === file.contentHash) continue;
        if (owner.contentHash === undefined) {
          changes.push({
            kind: 'attach-path',
            fileRefs: [relativePath],
            contentHash: file.contentHash,
            existingTrackId: owner.id,
            tagNames: [],
          });
          continue;
        }
        const conflict: LibraryScanChange = {
          kind: 'changed-path',
          fileRefs: [relativePath],
          contentHash: file.contentHash,
          previousContentHash: owner.contentHash,
          existingTrackId: owner.id,
          resolution: 'new-track',
          tagNames: [],
        };
        addSuggestions(conflict, [{ ...file, relativePath }]);
        changes.push(conflict);
        continue;
      }
      const storedRef = relativePath;
      const matchedByHash = hashes.get(file.contentHash);
      if (matchedByHash) {
        const change = changes.find(
          (candidate) =>
            candidate.kind === 'attach-path' && candidate.existingTrackId === matchedByHash.id,
        );
        if (change) change.fileRefs.push(storedRef);
        else
          changes.push({
            kind: 'attach-path',
            fileRefs: [storedRef],
            contentHash: file.contentHash,
            existingTrackId: matchedByHash.id,
            tagNames: [],
          });
        const target = changes.find(
          (candidate) =>
            candidate.kind === 'attach-path' && candidate.existingTrackId === matchedByHash.id,
        );
        if (target) addSuggestions(target, [file], false);
      } else {
        const sameHash = grouped.get(file.contentHash) ?? [];
        sameHash.push({ ...file, relativePath: storedRef });
        grouped.set(file.contentHash, sameHash);
      }
    }
    for (const [contentHash, sources] of grouped) {
      const changedPath = changes.find(
        (change) => change.kind === 'changed-path' && change.contentHash === contentHash,
      );
      if (changedPath) {
        changedPath.fileRefs = [
          ...new Set([...changedPath.fileRefs, ...sources.map((file) => file.relativePath)]),
        ];
        addSuggestions(changedPath, sources);
        continue;
      }
      const change: LibraryScanChange = {
        kind: 'new-track',
        fileRefs: [...new Set(sources.map((file) => file.relativePath))],
        contentHash,
        tagNames: [],
      };
      addSuggestions(change, sources);
      changes.push(change);
    }
    return { tracks: changes, tags: [...suggestions.values()] };
  }

  async applyLibraryScan(plan: LibraryScanPlan): Promise<void> {
    const rootPath = resolve(this.audioDirectory);
    const normalize = (value: string) => value.replace(/[\\\\/]+/g, '/').toLocaleLowerCase();
    const validateFileRef = (fileRef: unknown): string => {
      if (typeof fileRef !== 'string' || !fileRef.trim() || isAbsolute(fileRef))
        throw new Error('Scan plan paths must be non-empty relative paths');
      const resolved = resolve(rootPath, fileRef.replace(/[\\\\/]+/g, sep));
      const rootRelative = relative(rootPath, resolved);
      if (
        !rootRelative ||
        rootRelative === '..' ||
        rootRelative.startsWith(`..${sep}`) ||
        isAbsolute(rootRelative)
      )
        throw new Error('Scan plan paths must stay inside the selected library folder');
      return rootRelative.replace(/[\\\\]+/g, '/');
    };
    if (!plan || !Array.isArray(plan.tracks) || !Array.isArray(plan.tags))
      throw new Error('Invalid library scan plan');
    const plannedRefs = new Set<string>();
    const validatedPlan: LibraryScanPlan = {
      tags: plan.tags,
      tracks: plan.tracks.map((change) => {
        if (!change || !Array.isArray(change.fileRefs) || change.fileRefs.length === 0)
          throw new Error('Each scan change requires at least one file path');
        const fileRefs = change.fileRefs.map(validateFileRef);
        if (
          new Set(fileRefs.map(normalize)).size !== fileRefs.length ||
          fileRefs.some((fileRef) => plannedRefs.has(normalize(fileRef)))
        )
          throw new Error('Scan plan paths must be unique');
        fileRefs.forEach((fileRef) => plannedRefs.add(normalize(fileRef)));
        return { ...change, fileRefs };
      }),
    };
    await this.mutate((library) => {
      const tagIds = new Map<string, string>();
      const getTagId = (name: string): string => {
        const key = name.trim().toLocaleLowerCase();
        const existingId = tagIds.get(key);
        if (existingId) return existingId;
        const existing = library.tags().find((tag) => tag.name.toLocaleLowerCase() === key);
        const suggestion = validatedPlan.tags.find((tag) => tag.name.toLocaleLowerCase() === key);
        const tag =
          existing ??
          library.createTag(name, (suggestion?.type as TagType | undefined) ?? TagType.Ordinary);
        tagIds.set(key, tag.id);
        return tag.id;
      };
      const applyTags = (trackId: string, names: string[]) => {
        for (const name of names) library.assignTag(trackId, getTagId(name));
      };
      for (const change of validatedPlan.tracks) {
        if (change.kind === 'tempo' && change.existingTrackId) {
          const existing = library.tracks().find((track) => track.id === change.existingTrackId);
          if (
            !existing ||
            existing.contentHash !== change.contentHash ||
            !existing.fileRefs.some(
              (ref) =>
                normalize(isAbsolute(ref) ? relative(rootPath, ref) : ref) ===
                normalize(change.fileRefs[0] ?? ''),
            )
          )
            throw new Error('Track changed since scan');
          applyTags(change.existingTrackId, change.tagNames);
          applyProposedTempo(library, change.existingTrackId, change.tempoCandidates);
          continue;
        }
        if (change.kind === 'attach-path' && change.existingTrackId) {
          const existing = library
            .snapshot()
            .tracks.find((track) => track.id === change.existingTrackId);
          for (const fileRef of existing?.fileRefs ?? (existing ? [existing.fileRef] : [])) {
            if (!isAbsolute(fileRef)) continue;
            const existingRelativePath = relative(rootPath, resolve(fileRef));
            if (
              existingRelativePath === '..' ||
              existingRelativePath.startsWith(`..${sep}`) ||
              isAbsolute(existingRelativePath)
            )
              continue;
            const normalizedPath = existingRelativePath.replace(/[\\\\]+/g, '/');
            if (change.fileRefs.some((path) => normalize(path) === normalize(normalizedPath)))
              library.releaseFileRef(change.existingTrackId, fileRef);
          }
          library.attachFileRefs(change.existingTrackId, change.fileRefs, change.contentHash);
          applyTags(change.existingTrackId, change.tagNames);
          applyProposedTempo(library, change.existingTrackId, change.tempoCandidates);
          continue;
        }
        if (change.kind === 'changed-path' && change.existingTrackId) {
          if (change.resolution === 'same-track') {
            library.attachFileRefs(change.existingTrackId, change.fileRefs, change.contentHash);
            applyTags(change.existingTrackId, change.tagNames);
            applyProposedTempo(library, change.existingTrackId, change.tempoCandidates);
            continue;
          }
          for (const fileRef of change.fileRefs)
            library.releaseFileRef(change.existingTrackId, fileRef);
        }
        const fileRef = change.fileRefs[0];
        if (!fileRef) continue;
        const track = library.addTrack({
          id: crypto.randomUUID(),
          fileRef,
          fileRefs: [...new Set(change.fileRefs)],
          contentHash: change.contentHash,
        });
        applyTags(track.id, change.tagNames);
        applyProposedTempo(library, track.id, change.tempoCandidates);
      }
    });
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

  async previewImportMatches(
    plan: FolderImportPlan,
    signal?: AbortSignal,
  ): Promise<Array<LibraryImportTrackMatch | null>> {
    return this.serialize(async () => {
      const library = await this.library();
      const snapshot = library.snapshot();
      const hashesByFileRef = new Map<string, Promise<string>>();
      const sizesByFileRef = new Map<string, Promise<number>>();
      const matches: Array<LibraryImportTrackMatch | null> = [];
      for (const track of plan.tracks) {
        signal?.throwIfAborted();
        const match = await this.matchImportTrack(
          track.sourcePaths,
          track.contentHash,
          library,
          snapshot,
          hashesByFileRef,
          sizesByFileRef,
          signal,
        );
        matches.push(match);
      }
      return matches;
    });
  }

  private async matchImportTrack(
    sourcePaths: readonly string[],
    contentHash: string,
    library: Library,
    snapshot: LibrarySnapshot,
    hashesByFileRef: Map<string, Promise<string>>,
    sizesByFileRef: Map<string, Promise<number>>,
    signal?: AbortSignal,
  ): Promise<LibraryImportTrackMatch | null> {
    const sourceMatch = sourcePaths
      .map((sourcePath) => library.trackBySourceRef(sourcePath))
      .find((track) => track !== undefined);
    if (sourceMatch) return { kind: 'source', trackId: sourceMatch.id };
    if (!this.files.contentHash) return null;

    let sourceSize: number | undefined;
    if (this.files.fileSize) {
      const sourcePath = sourcePaths[0];
      if (sourcePath) sourceSize = await this.files.fileSize(sourcePath, signal);
    }
    for (const track of snapshot.tracks) {
      signal?.throwIfAborted();
      const storedPath = resolve(this.audioDirectory, track.fileRef);
      if (sourceSize !== undefined && this.files.fileSize) {
        let size = sizesByFileRef.get(track.fileRef);
        if (!size) {
          size = this.files.fileSize(storedPath, signal);
          sizesByFileRef.set(track.fileRef, size);
        }
        if ((await size) !== sourceSize) continue;
      }
      let hash = hashesByFileRef.get(track.fileRef);
      if (!hash) {
        hash = this.files.contentHash(storedPath, signal);
        hashesByFileRef.set(track.fileRef, hash);
      }
      if ((await hash) === contentHash) return { kind: 'content', trackId: track.id };
    }
    return null;
  }

  async importFolder(
    plan: FolderImportPlan,
    signal?: AbortSignal,
    onCommit?: () => void,
  ): Promise<{
    imported: string[];
    alreadyImported: string[];
    failed: Array<{ path: string; error: string }>;
    outcomes: Array<{ status: 'new' | 'updated' | 'unchanged'; sourcePaths: string[] }>;
    summary: {
      newRecords: number;
      updatedRecords: number;
      unchangedRecords: number;
      failedSourcePaths: number;
    };
  }> {
    return this.serialize(async () => {
      const library = await this.library();
      const before = library.snapshot();
      const revision = library.currentRevision;
      const copiedFileRefs: string[] = [];
      const imported: string[] = [];
      const alreadyImported: string[] = [];
      const failed: Array<{ path: string; error: string }> = [];
      const sourcePathsByTrackId = new Map<string, Set<string>>();
      const failedSourcePaths = new Set<string>();
      const tagIds = new Map<string, string>();
      const tagTypes = new Map(
        plan.tags.map((tag) => [tag.name.trim().toLocaleLowerCase(), tag.type]),
      );
      const selectedTagNames = new Set(tagTypes.keys());
      const hashesByFileRef = new Map<string, Promise<string>>();
      const sizesByFileRef = new Map<string, Promise<number>>();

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
            let match: LibraryImportTrackMatch | null = existing
              ? { kind: 'source', trackId: existing.id }
              : null;
            if (!match && this.files.contentHash) {
              const currentHash = await this.files.contentHash(sourceFile, signal);
              signal?.throwIfAborted();
              if (currentHash !== plannedTrack.contentHash) {
                throw new Error('Файл изменился после сканирования. Пересканируйте папку.');
              }
              match = await this.matchImportTrack(
                plannedTrack.sourcePaths,
                currentHash,
                library,
                before,
                hashesByFileRef,
                sizesByFileRef,
                signal,
              );
            }
            let trackId: string;
            if (match?.kind === 'source') {
              trackId = match.trackId;
              library.addSourceRefs(trackId, plannedTrack.sourcePaths);
              alreadyImported.push(...plannedTrack.sourcePaths);
            } else if (match?.kind === 'content') {
              trackId = match.trackId;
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
            if (match?.kind !== 'source') {
              for (const tagName of plannedTrack.tagNames) {
                if (!selectedTagNames.has(tagName.trim().toLocaleLowerCase())) continue;
                library.assignTag(trackId, getTagId(tagName));
              }
            }
            applyProposedTempo(library, trackId, plannedTrack.tempoCandidates);
            if (match?.kind !== 'source') imported.push(...plannedTrack.sourcePaths);
            const sourcePaths = sourcePathsByTrackId.get(trackId) ?? new Set<string>();
            plannedTrack.sourcePaths.forEach((path) => sourcePaths.add(path));
            sourcePathsByTrackId.set(trackId, sourcePaths);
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
            plannedTrack.sourcePaths.forEach((path) => failedSourcePaths.add(path));
          }
        }
        signal?.throwIfAborted();
        if (imported.length > 0 || alreadyImported.length > 0) {
          onCommit?.();
          await library.save();
        }
        const finalTracks = new Map(library.snapshot().tracks.map((track) => [track.id, track]));
        const originalTracks = new Map(before.tracks.map((track) => [track.id, track]));
        const outcomes: Array<{
          status: 'new' | 'updated' | 'unchanged';
          sourcePaths: string[];
        }> = [];
        for (const [trackId, sourcePaths] of sourcePathsByTrackId) {
          const currentTrack = finalTracks.get(trackId);
          if (!currentTrack) continue;
          const previousTrack = originalTracks.get(trackId);
          const status = !previousTrack
            ? 'new'
            : JSON.stringify(previousTrack) === JSON.stringify(currentTrack)
              ? 'unchanged'
              : 'updated';
          outcomes.push({ status, sourcePaths: [...sourcePaths] });
        }
        return {
          imported,
          alreadyImported,
          failed,
          outcomes,
          summary: {
            newRecords: outcomes.filter((outcome) => outcome.status === 'new').length,
            updatedRecords: outcomes.filter((outcome) => outcome.status === 'updated').length,
            unchangedRecords: outcomes.filter((outcome) => outcome.status === 'unchanged').length,
            failedSourcePaths: failedSourcePaths.size,
          },
        };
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
