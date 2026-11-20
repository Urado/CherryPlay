import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { filterTracksByAllTags, tapTempo, CatalogTrack } from '..';
import { FileLibraryRepository } from '../repository';

describe('Library edge cases', () => {
  it('uses only the latest five tap intervals', () => {
    expect(tapTempo([0, 1000, 2000, 2500, 3000, 3500, 4000])).toBe(120);
  });

  it('starts a fresh measurement after a pause over two seconds', () => {
    expect(tapTempo([0, 500, 1000, 5000, 5500, 6000])).toBe(120);
  });

  it('does not match a group when selected tags are split across its tracks', () => {
    const first = CatalogTrack.create({ id: 'first', fileRef: 'first.mp3' }).assignTag('a');
    const second = CatalogTrack.create({ id: 'second', fileRef: 'second.mp3' }).assignTag('b');
    expect(filterTracksByAllTags([first, second], ['a', 'b'])).toEqual([]);
  });

  it('allows only one concurrent file save for a revision across repository instances', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'library-edge-'));
    const catalog = join(directory, 'library.json');
    const firstRepository = new FileLibraryRepository();
    const secondRepository = new FileLibraryRepository();
    try {
      const snapshot = { tracks: [], tags: [], groups: [] };
      const results = await Promise.all([
        firstRepository.save(catalog, snapshot, 0),
        secondRepository.save(catalog, snapshot, 0),
      ]);
      expect(results.filter((result) => result.status === 'saved')).toHaveLength(1);
      expect(results.filter((result) => result.status === 'conflict')).toHaveLength(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
