import { dirname } from 'node:path';

import type { LibraryRepository } from './contracts';
import { NodeLibraryFileStore, type LibraryFileStore } from './fileStore';
import { LibraryUseCases } from './useCases';

export class LibraryApplication extends LibraryUseCases {
  static async createLibrary(
    repository: LibraryRepository,
    directory: string,
  ): Promise<
    | { status: 'created'; catalogRef: string }
    | { status: 'already-exists'; catalogRef: string }
    | { status: 'error'; error: unknown }
  > {
    const catalogRef = `${directory.replace(/[\\/]+$/, '')}/library.json`;
    try {
      const existing = await repository.load(catalogRef);
      if (existing.status === 'found') return { status: 'already-exists', catalogRef };
      if (existing.status === 'error' || existing.status === 'corrupt')
        return { status: 'error', error: existing };
      const saved = await repository.save(catalogRef, { tracks: [], tags: [], groups: [] }, 0);
      if (saved.status === 'saved') return { status: 'created', catalogRef };
      if (saved.status === 'conflict') return { status: 'already-exists', catalogRef };
      return { status: 'error', error: saved };
    } catch (error) {
      return { status: 'error', error };
    }
  }

  constructor(
    repository: LibraryRepository,
    catalogRef = 'library',
    files: LibraryFileStore = new NodeLibraryFileStore(),
  ) {
    super(repository, catalogRef, dirname(catalogRef), files);
  }
}
