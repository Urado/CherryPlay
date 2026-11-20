import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LibraryApplication } from '../application';
import { FileLibraryRepository } from '../repository';

describe('concurrent library creation', () => {
  it('creates once and preserves the winning catalog', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'library-create-race-'));
    const directory = join(parent, 'library');

    try {
      const results = await Promise.all([
        LibraryApplication.createLibrary(new FileLibraryRepository(), directory),
        LibraryApplication.createLibrary(new FileLibraryRepository(), directory),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual(['already-exists', 'created']);
      const created = results.find((result) => result.status === 'created');
      if (!created || created.status !== 'created') throw new Error('No creation result');
      // The catalog path is created in the temporary directory allocated above.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const catalog: unknown = JSON.parse(await readFile(created.catalogRef, 'utf8'));
      if (
        !catalog ||
        typeof catalog !== 'object' ||
        !('snapshot' in catalog) ||
        !('revision' in catalog)
      ) {
        throw new Error('Expected a persisted catalog');
      }
      expect(catalog.snapshot).toEqual({ tracks: [], tags: [], groups: [] });
      expect(catalog.revision).toBe(1);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
