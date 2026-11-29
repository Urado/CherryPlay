/** @jest-environment node */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CatalogTrack } from '../../Domains/Library';
import { Library } from '../../Domains/Library/library';
import { FileLibraryRepository } from '../../Domains/Library/repository';

describe('library tempo candidate domain persistence', () => {
  let directory = '';
  let catalog = '';

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-tempo-domain-'));
    catalog = join(directory, 'library.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('round-trips candidates without changing selected BPM or meter', async () => {
    const repository = new FileLibraryRepository();
    const library = await Library.open(repository, catalog);
    library.addTrack({ id: 'track', fileRef: 'track.wav' });
    library.setBpm('track', 123);
    library.setTimeSignature('track', '3/4');
    const candidates = [
      { bpm: 123, timeSignature: '3/4' },
      { bpm: 62, timeSignature: '6/8' },
    ];
    library.setTempoCandidates('track', candidates);
    candidates[0].bpm = 999;
    candidates[1].timeSignature = '2/4';
    const exposedSnapshot = library.snapshot();
    const exposedCandidate = exposedSnapshot.tracks[0]?.tempoCandidates?.[0];
    if (exposedCandidate) exposedCandidate.bpm = 888;
    library.setBpm('track', 124);
    await library.save();

    const raw = JSON.parse(await readFile(catalog, 'utf8')) as {
      snapshot: {
        tracks: Array<{ tempoCandidates?: Array<{ bpm: number; timeSignature: string }> }>;
      };
    };
    expect(raw.snapshot.tracks[0]?.tempoCandidates).toEqual([
      { bpm: 123, timeSignature: '3/4' },
      { bpm: 62, timeSignature: '6/8' },
    ]);
    const reopened = await Library.open(repository, catalog);
    expect(reopened.snapshot().tracks[0]).toMatchObject({
      bpm: 124,
      timeSignature: '3/4',
      tempoCandidates: raw.snapshot.tracks[0]?.tempoCandidates,
    });
  });

  it('copies candidate objects when creating a domain track', () => {
    const candidate = { bpm: 120, timeSignature: '4/4' };
    const track = CatalogTrack.create({
      id: 'track',
      fileRef: 'track.wav',
      tempoCandidates: [candidate],
    });
    candidate.bpm = 130;

    expect(track.tempoCandidates).toEqual([{ bpm: 120, timeSignature: '4/4' }]);
  });

  it('accepts legacy catalogs without candidates and rejects malformed persisted candidates', async () => {
    const repository = new FileLibraryRepository();
    await writeFile(
      catalog,
      JSON.stringify({
        revision: 1,
        snapshot: {
          tracks: [{ id: 'track', fileRef: 'track.wav', tagIds: [] }],
          tags: [],
          groups: [],
        },
      }),
    );
    expect((await repository.load(catalog)).status).toBe('found');
    await writeFile(
      catalog,
      JSON.stringify({
        revision: 1,
        snapshot: {
          tracks: [
            {
              id: 'track',
              fileRef: 'track.wav',
              tagIds: [],
              tempoCandidates: [{ bpm: 120.5, timeSignature: '4/4' }],
            },
          ],
          tags: [],
          groups: [],
        },
      }),
    );
    expect((await repository.load(catalog)).status).toBe('corrupt');
  });

  it('rejects invalid lists and more than five candidates', async () => {
    const repository = new FileLibraryRepository();
    const library = await Library.open(repository, catalog);
    library.addTrack({ id: 'track', fileRef: 'track.wav' });
    const invalidLists = [
      [{ bpm: 120.5, timeSignature: '4/4' }],
      [{ bpm: 0, timeSignature: '4/4' }],
      [{ bpm: 120, timeSignature: '3/3' }],
      Array.from({ length: 6 }, (_, index) => ({ bpm: 100 + index, timeSignature: '4/4' })),
    ];
    for (const candidates of invalidLists) {
      expect(() => library.setTempoCandidates('track', candidates)).toThrow();
    }
  });
});
