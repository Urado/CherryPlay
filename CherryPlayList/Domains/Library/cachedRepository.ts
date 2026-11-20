import type { LibraryRepository, LibrarySnapshot, LoadResult, SaveResult } from './repository';

const clone = <T>(value: T): T => structuredClone(value);

export class CachedLibraryRepository implements LibraryRepository {
  private readonly cache = new Map<string, { revision: number; snapshot: LibrarySnapshot }>();

  constructor(private readonly backing: LibraryRepository) {}

  async load(catalogRef: string): Promise<LoadResult> {
    const cached = this.cache.get(catalogRef);
    if (cached) {
      return { status: 'found', revision: cached.revision, snapshot: clone(cached.snapshot) };
    }

    const result = await this.backing.load(catalogRef);
    if (result.status === 'found') {
      this.cache.set(catalogRef, { revision: result.revision, snapshot: clone(result.snapshot) });
      return { status: 'found', revision: result.revision, snapshot: clone(result.snapshot) };
    }
    if (result.status === 'not-found') {
      this.cache.set(catalogRef, { revision: 0, snapshot: { tracks: [], tags: [], groups: [] } });
    }
    return result;
  }

  async save(
    catalogRef: string,
    snapshot: LibrarySnapshot,
    expectedRevision: number,
  ): Promise<SaveResult> {
    const result = await this.backing.save(catalogRef, clone(snapshot), expectedRevision);
    if (result.status === 'saved') {
      this.cache.set(catalogRef, { revision: result.revision, snapshot: clone(snapshot) });
    }
    return result;
  }

  async refresh(catalogRef: string): Promise<LoadResult> {
    this.cache.delete(catalogRef);
    return this.load(catalogRef);
  }

  filterByAllTags(catalogRef: string, tagIds: readonly string[]): string[] {
    const cached = this.cache.get(catalogRef);
    if (!cached) throw new Error('Catalog must be loaded before filtering');
    return cached.snapshot.tracks
      .filter((track) => tagIds.every((tagId) => track.tagIds.includes(tagId)))
      .map((track) => track.id);
  }
}
