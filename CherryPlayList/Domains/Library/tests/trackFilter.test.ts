import { describe, expect, it } from 'vitest';

import { filterLibraryTracks } from '../trackFilter';

const tracks = [
  {
    id: 'fast',
    title: 'Salsa Night.mp3',
    bpm: 120,
    tpm: 60,
    timeSignature: '4/4',
    tags: ['salsa', 'energetic'],
  },
  {
    id: 'slow',
    title: 'Slow Waltz.mp3',
    bpm: 90,
    tpm: 30,
    timeSignature: '3/4',
    tags: ['waltz', 'romantic'],
  },
  {
    id: 'unmeasured',
    title: 'Unmeasured track.mp3',
    tags: ['salsa', 'romantic'],
  },
];

describe('filterLibraryTracks', () => {
  it('combines title, inclusive BPM and TPM ranges, selected meters, and tags with AND', () => {
    const result = filterLibraryTracks(tracks, {
      query: ' SALSA ',
      bpm: { min: 120, max: 120 },
      tpm: { min: 60, max: 60 },
      timeSignatures: ['4/4', '3/4'],
      danceTags: ['salsa'],
      otherTags: ['energetic'],
    });

    expect(result.map((track) => track.id)).toEqual(['fast']);
  });

  it('matches any selected meter', () => {
    const result = filterLibraryTracks(tracks, { timeSignatures: ['3/4', '4/4'] });

    expect(result.map((track) => track.id)).toEqual(['fast', 'slow']);
  });

  it('requires every selected tag across both tag groups', () => {
    const result = filterLibraryTracks(tracks, {
      danceTags: ['salsa'],
      otherTags: ['romantic'],
    });

    expect(result.map((track) => track.id)).toEqual(['unmeasured']);
  });

  it('includes range endpoints and excludes tracks without a value when a range is active', () => {
    expect(
      filterLibraryTracks(tracks, { bpm: { min: 90, max: 120 } }).map((track) => track.id),
    ).toEqual(['fast', 'slow']);
    expect(filterLibraryTracks(tracks, { bpm: { min: 100 } }).map((track) => track.id)).toEqual([
      'fast',
    ]);
  });

  it('returns all tracks when no criteria are selected', () => {
    expect(filterLibraryTracks(tracks, {}).map((track) => track.id)).toEqual([
      'fast',
      'slow',
      'unmeasured',
    ]);
  });
});
