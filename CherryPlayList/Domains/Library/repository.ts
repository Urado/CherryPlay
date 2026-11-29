import { promises as fs } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { LibraryRepository, LibrarySnapshot, LoadResult, SaveResult } from './contracts';

import { isTimeSignature, TagType, validateTempoCandidates } from '.';

export type {
  GroupSnapshot,
  LibraryRepository,
  LibrarySnapshot,
  LoadResult,
  SaveResult,
  TagSnapshot,
  TrackSnapshot,
} from './contracts';

const clone = <T>(value: T): T => {
  return structuredClone(value);
};

const validate = (snapshot: LibrarySnapshot): string | undefined => {
  if (
    !snapshot ||
    !Array.isArray(snapshot.tracks) ||
    !Array.isArray(snapshot.tags) ||
    !Array.isArray(snapshot.groups)
  ) {
    return 'Snapshot must contain tracks, tags, and groups';
  }
  const unique = (ids: string[]) => new Set(ids).size === ids.length;
  const uniqueTagNames = (names: string[]) =>
    new Set(names.map((name) => name.trim().toLocaleLowerCase())).size === names.length;
  const isPersistedTagType = (type: string) =>
    Object.values(TagType).includes(type as TagType) || type === 'style';
  if (
    !unique(snapshot.tracks.map((item) => item.id)) ||
    !unique(snapshot.tags.map((item) => item.id)) ||
    !unique(snapshot.groups.map((item) => item.id))
  ) {
    return 'Entity IDs must be unique';
  }
  const tagIds = new Set(snapshot.tags.map((item) => item.id));
  const trackIds = new Set(snapshot.tracks.map((item) => item.id));
  const groupedTrackIds = new Set<string>();
  const sourceRefs = new Set<string>();
  const fileRefs = new Set<string>();
  for (const track of snapshot.tracks) {
    if (
      !track.id ||
      typeof track.fileRef !== 'string' ||
      !Array.isArray(track.tagIds) ||
      track.tagIds.some((id) => !tagIds.has(id))
    )
      return 'Invalid track reference';
    if (track.fileRefs !== undefined && !Array.isArray(track.fileRefs))
      return 'Invalid file references';
    const physicalRefs = track.fileRefs ?? [track.fileRef];
    if (
      new Set(physicalRefs).size !== physicalRefs.length ||
      physicalRefs.some(
        (reference) => typeof reference !== 'string' || !reference || fileRefs.has(reference),
      ) ||
      (physicalRefs.length === 0 && track.fileRefs === undefined) ||
      (physicalRefs.length > 0 && (!track.fileRef || !physicalRefs.includes(track.fileRef)))
    )
      return 'File references must be unique and include the primary path';
    physicalRefs.forEach((reference) => fileRefs.add(reference));
    if (track.contentHash !== undefined && (!track.contentHash || !track.contentHash.trim()))
      return 'Invalid content hash';
    if (track.sourceRefs !== undefined && !Array.isArray(track.sourceRefs))
      return 'Invalid source references';
    const allReferences = [track.sourceRef, ...(track.sourceRefs ?? [])].filter(
      (reference): reference is string => reference !== undefined,
    );
    const references = new Set(allReferences);
    if (
      references.size !== allReferences.length ||
      allReferences.some((reference) => !reference || sourceRefs.has(reference))
    )
      return 'Source references must be unique';
    references.forEach((reference) => sourceRefs.add(reference));
    if (track.bpm !== undefined && (!Number.isFinite(track.bpm) || track.bpm <= 0))
      return 'Invalid BPM';
    if (track.timeSignature !== undefined && !isTimeSignature(track.timeSignature))
      return 'Invalid time signature';
    if (track.tpm !== undefined && (!Number.isFinite(track.tpm) || track.tpm <= 0))
      return 'Invalid TPM';
    if (track.tempoCandidates !== undefined) {
      try {
        validateTempoCandidates(track.tempoCandidates);
      } catch {
        return 'Invalid tempo candidates';
      }
    }
  }
  if (
    snapshot.tags.some(
      (tag) =>
        !tag ||
        typeof tag.id !== 'string' ||
        !tag.id ||
        typeof tag.name !== 'string' ||
        !tag.name.trim() ||
        typeof tag.type !== 'string' ||
        !isPersistedTagType(tag.type),
    )
  )
    return 'Invalid tag';
  if (!uniqueTagNames(snapshot.tags.map((tag) => tag.name))) return 'Tag names must be unique';
  for (const group of snapshot.groups) {
    if (
      !group.id ||
      group.trackIds.length === 0 ||
      !unique(group.trackIds) ||
      group.trackIds.some((id) => !trackIds.has(id))
    )
      return 'Invalid group reference';
    for (const trackId of group.trackIds) {
      if (groupedTrackIds.has(trackId)) return 'A track may belong to only one group';
      groupedTrackIds.add(trackId);
    }
  }
  return undefined;
};

export class InMemoryLibraryRepository implements LibraryRepository {
  private readonly catalogs = new Map<string, { revision: number; snapshot: LibrarySnapshot }>();
  private readonly locks = new Map<string, Promise<void>>();

  load(catalogRef: string): Promise<LoadResult> {
    const entry = this.catalogs.get(catalogRef);
    return Promise.resolve(
      entry
        ? { status: 'found', revision: entry.revision, snapshot: clone(entry.snapshot) }
        : { status: 'not-found' },
    );
  }

  async save(
    catalogRef: string,
    snapshot: LibrarySnapshot,
    expectedRevision: number,
  ): Promise<SaveResult> {
    const previous = this.locks.get(catalogRef) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolveLock) => {
      release = resolveLock;
    });
    this.locks.set(
      catalogRef,
      previous.then(() => current),
    );
    await previous;
    try {
      const problem = validate(snapshot);
      if (problem) return { status: 'invalid', reason: problem };
      const currentRevision = this.catalogs.get(catalogRef)?.revision ?? 0;
      if (currentRevision !== expectedRevision) return { status: 'conflict', currentRevision };
      const revision = currentRevision + 1;
      this.catalogs.set(catalogRef, { revision, snapshot: clone(snapshot) });
      return { status: 'saved', revision };
    } finally {
      release();
    }
  }
}

export class FileLibraryRepository implements LibraryRepository {
  private static readonly locks = new Map<string, Promise<void>>();

  private async withFileLock<T>(target: string, action: () => Promise<T>): Promise<T> {
    const lockPath = `${target}.lock`;
    let handle;
    const deadline = Date.now() + 5000;
    while (!handle) {
      try {
        handle = await fs.open(lockPath, 'wx');
      } catch (error) {
        if (
          !(
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'EEXIST'
          )
        )
          throw error;
        if (Date.now() >= deadline)
          throw new Error(`Timed out waiting for library lock: ${lockPath}`);
        await new Promise((resolveWait) => setTimeout(resolveWait, 25));
      }
    }
    try {
      return await action();
    } finally {
      await handle.close();
      await fs.rm(lockPath, { force: true });
    }
  }

  async load(catalogRef: string): Promise<LoadResult> {
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(resolve(catalogRef), 'utf8'));
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !('revision' in parsed) ||
        !('snapshot' in parsed)
      )
        return { status: 'corrupt' };
      const value = parsed;
      if (
        !Number.isSafeInteger(value.revision) ||
        typeof value.revision !== 'number' ||
        validate(value.snapshot as LibrarySnapshot)
      )
        return { status: 'corrupt' };
      return {
        status: 'found',
        revision: value.revision,
        snapshot: clone(value.snapshot as LibrarySnapshot),
      };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT')
        return { status: 'not-found' };
      if (error instanceof SyntaxError) return { status: 'corrupt' };
      return { status: 'error', error };
    }
  }

  async save(
    catalogRef: string,
    snapshot: LibrarySnapshot,
    expectedRevision: number,
  ): Promise<SaveResult> {
    const problem = validate(snapshot);
    if (problem) return { status: 'invalid', reason: problem };
    const target = resolve(catalogRef);
    await fs.mkdir(dirname(target), { recursive: true });
    const previousLock = FileLibraryRepository.locks.get(target) ?? Promise.resolve();
    let release!: () => void;
    const lock = new Promise<void>((resolveLock) => {
      release = resolveLock;
    });
    FileLibraryRepository.locks.set(
      target,
      previousLock.then(() => lock),
    );
    await previousLock;
    try {
      return await this.withFileLock(target, async () => {
        const previous = await this.load(catalogRef);
        const currentRevision = previous.status === 'found' ? previous.revision : 0;
        if (previous.status === 'corrupt')
          return { status: 'error', error: new Error('Catalog is corrupt') };
        if (previous.status === 'error') return previous;
        if (currentRevision !== expectedRevision) return { status: 'conflict', currentRevision };
        const revision = currentRevision + 1;
        const temporary = `${target}.${crypto.randomUUID()}.tmp`;
        try {
          await fs.mkdir(dirname(target), { recursive: true });
          await fs.writeFile(temporary, JSON.stringify({ revision, snapshot }), {
            encoding: 'utf8',
            flag: 'w',
          });
          await fs.rename(temporary, target);
          return { status: 'saved', revision };
        } catch (error) {
          await fs.rm(temporary, { force: true }).catch(() => undefined);
          return { status: 'error', error };
        }
      });
    } finally {
      release();
    }
  }
}
