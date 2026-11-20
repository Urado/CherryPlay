import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LibraryApplication } from '../application';
import { FileLibraryRepository } from '../repository';

describe('create library in a selected folder', () => {
  it('creates an empty catalog in the selected folder', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'library-create-'));
    const directory = join(parent, 'new-library');

    try {
      const result = await LibraryApplication.createLibrary(new FileLibraryRepository(), directory);

      expect(result.status).toBe('created');
      if (result.status !== 'created') throw new Error('Expected library creation to succeed');
      await access(result.catalogRef);
      // The catalog path is created in the temporary directory allocated above.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const catalog: unknown = JSON.parse(await readFile(result.catalogRef, 'utf8'));
      if (!catalog || typeof catalog !== 'object' || !('snapshot' in catalog)) {
        throw new Error('Expected a catalog snapshot');
      }
      expect(catalog.snapshot).toEqual({ tracks: [], tags: [], groups: [] });
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it('does not overwrite an existing catalog when creation is repeated', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'library-create-existing-'));

    try {
      const first = await LibraryApplication.createLibrary(new FileLibraryRepository(), directory);
      if (first.status !== 'created') throw new Error('Expected first library creation to succeed');
      // The catalog path is returned by createLibrary in the temporary directory.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const before = await readFile(first.catalogRef, 'utf8');

      const second = await LibraryApplication.createLibrary(new FileLibraryRepository(), directory);

      expect(second.status).toBe('already-exists');
      // The catalog path is returned by createLibrary in the temporary directory.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      expect(await readFile(first.catalogRef, 'utf8')).toBe(before);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('returns an error when the selected location cannot be created', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'library-create-denied-'));
    const fileInsteadOfDirectory = join(parent, 'occupied');
    const { writeFile } = await import('node:fs/promises');
    await writeFile(fileInsteadOfDirectory, 'occupied');

    try {
      const result = await LibraryApplication.createLibrary(
        new FileLibraryRepository(),
        join(fileInsteadOfDirectory, 'child'),
      );

      expect(result.status).toBe('error');
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
