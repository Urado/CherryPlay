/** @jest-environment node */

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Library } from '../../Domains/Library/library';
import { FileLibraryRepository } from '../../Domains/Library/repository';

describe('library TPM persistence', () => {
  let directory = '';
  let catalog = '';

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-tpm-'));
    catalog = join(directory, 'library.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('round-trips track and candidate TPM without changing BPM, meter, or candidates', async () => {
    const repository = new FileLibraryRepository();
    const library = await Library.open(repository, catalog);
    library.addTrack({ id: 'track', fileRef: 'track.wav' });
    library.setBpm('track', 123);
    library.setTimeSignature('track', '3/4');
    library.setTempoCandidates('track', [
      { bpm: 123, timeSignature: '3/4', tpm: 41.125 },
      { bpm: 62, timeSignature: '6/8', tpm: 20.625 },
    ]);
    const setTpm: unknown = Reflect.get(library, 'setTpm');
    expect(typeof setTpm).toBe('function');
    if (typeof setTpm !== 'function') throw new Error('Missing TPM operation');
    Reflect.apply(setTpm, library, ['track', 41.125]);
    library.setBpm('track', 124);
    library.setTimeSignature('track', '4/4');
    await library.save();

    const reopened = await Library.open(repository, catalog);
    const track = reopened.snapshot().tracks[0];
    expect(track).toMatchObject({
      bpm: 124,
      timeSignature: '4/4',
      tpm: 41.125,
      tempoCandidates: [
        { bpm: 123, timeSignature: '3/4', tpm: 41.125 },
        { bpm: 62, timeSignature: '6/8', tpm: 20.625 },
      ],
    });
  });

  it('keeps legacy catalogs without TPM valid and rejects malformed stored TPM values', async () => {
    const repository = new FileLibraryRepository();
    const legacy = {
      revision: 1,
      snapshot: {
        tracks: [{ id: 'track', fileRef: 'track.wav', tagIds: [] }],
        tags: [],
        groups: [],
      },
    };
    await writeFile(catalog, JSON.stringify(legacy));
    expect((await repository.load(catalog)).status).toBe('found');
    const reopenedLegacy = await Library.open(repository, catalog);
    expect(reopenedLegacy.tracks()[0]?.tpm).toBeUndefined();

    const invalidTpm = {
      ...legacy,
      snapshot: {
        ...legacy.snapshot,
        tracks: [{ ...legacy.snapshot.tracks[0], tpm: Number.POSITIVE_INFINITY }],
      },
    };
    await writeFile(catalog, JSON.stringify(invalidTpm));
    expect((await repository.load(catalog)).status).toBe('corrupt');

    const invalidCandidateTpm = {
      ...legacy,
      snapshot: {
        ...legacy.snapshot,
        tracks: [
          {
            ...legacy.snapshot.tracks[0],
            tempoCandidates: [{ bpm: 120, timeSignature: '4/4', tpm: 0 }],
          },
        ],
      },
    };
    await writeFile(catalog, JSON.stringify(invalidCandidateTpm));
    expect((await repository.load(catalog)).status).toBe('corrupt');
  });

  it('rejects non-positive and non-finite TPM values', async () => {
    const library = await Library.open(new FileLibraryRepository(), catalog);
    library.addTrack({ id: 'track', fileRef: 'track.wav' });
    const setTpm: unknown = Reflect.get(library, 'setTpm');
    expect(typeof setTpm).toBe('function');
    if (typeof setTpm !== 'function') throw new Error('Missing TPM operation');

    for (const invalid of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => {
        Reflect.apply(setTpm, library, ['track', invalid]);
      }).toThrow();
    }
  });
});
