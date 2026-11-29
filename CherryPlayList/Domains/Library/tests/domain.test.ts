import { describe, expect, it } from 'vitest';

import {
  CatalogTrack,
  Tag,
  TagType,
  TrackGroup,
  filterTracksByAllTags,
  importTrack,
  tapTempo,
} from '..';

describe('CatalogTrack', () => {
  it('represents one audio version at one or more paths and may exist outside a group', () => {
    const input = {
      id: 'track-1',
      fileRef: 'Tango/song.mp3',
      fileRefs: ['Tango/song.mp3', 'Favorites/song-copy.mp3'],
      contentHash: 'sha256:version-1',
    };
    const track = CatalogTrack.create(input);

    expect(track.groupId).toBeUndefined();
    expect(input.fileRefs).toContain(track.fileRef);
    expect(new Set(Reflect.get(track, 'fileRefs'))).toEqual(new Set(input.fileRefs));
    expect(Reflect.get(track, 'contentHash')).toBe(input.contentHash);
    expect(track.bpm).toBeUndefined();
  });

  it('keeps BPM and tag assignments on the individual track', () => {
    const tag = Tag.create({ id: 'tag-1', name: 'Waltz', type: TagType.Dance });
    const track = CatalogTrack.create({ id: 'track-1', fileRef: 'song.mp3' })
      .assignTag(tag.id)
      .setBpm(120);
    expect(track.tagIds).toEqual(['tag-1']);
    expect(track.bpm).toBe(120);
  });

  it('does not duplicate an already assigned tag', () => {
    const track = CatalogTrack.create({ id: 'track-1', fileRef: 'song.mp3' })
      .assignTag('tag-1')
      .assignTag('tag-1');
    expect(track.tagIds).toEqual(['tag-1']);
  });

  it('rejects invalid BPM values', () => {
    const track = CatalogTrack.create({ id: 'track-1', fileRef: 'song.mp3' });
    expect(() => track.setBpm(0)).toThrow();
    expect(() => track.setBpm(Number.NaN)).toThrow();
  });
});

describe('Tag', () => {
  it('requires a non-empty name and a display type', () => {
    expect(() => Tag.create({ id: 'tag-1', name: ' ', type: TagType.Ordinary })).toThrow();
    expect(() => Tag.create({ id: 'tag-1', name: 'Waltz', type: '' as TagType })).toThrow();
    expect(() => Tag.create({ id: 'tag-2', name: 'Waltz', type: 'other' as TagType })).toThrow();
    expect(Tag.create({ id: 'tag-3', name: 'Waltz', type: TagType.Ordinary }).type).toBe(
      TagType.Ordinary,
    );
  });
});

describe('TrackGroup', () => {
  it('derives common tags as the intersection across member tracks', () => {
    const tracks = [
      CatalogTrack.create({ id: 'a', fileRef: 'a.mp3' }).assignTag('shared').assignTag('only-a'),
      CatalogTrack.create({ id: 'b', fileRef: 'b.flac' }).assignTag('shared'),
    ];
    const group = TrackGroup.create({ id: 'g', trackIds: ['a', 'b'] });
    expect(group.commonTagIds(tracks)).toEqual(['shared']);
  });

  it('assigns a tag to all tracks by default', () => {
    const tracks = [
      CatalogTrack.create({ id: 'a', fileRef: 'a.mp3' }),
      CatalogTrack.create({ id: 'b', fileRef: 'b.flac' }),
      CatalogTrack.create({ id: 'outside', fileRef: 'outside.mp3' }),
    ];
    const group = TrackGroup.create({ id: 'g', trackIds: ['a', 'b'] });
    expect(TrackGroup.assignTag(tracks, group, 'tag').map((track) => track.tagIds)).toEqual([
      ['tag'],
      ['tag'],
      [],
    ]);
  });

  it('allows explicit assignment only to selected member tracks', () => {
    const tracks = [
      CatalogTrack.create({ id: 'a', fileRef: 'a.mp3' }),
      CatalogTrack.create({ id: 'b', fileRef: 'b.flac' }),
      CatalogTrack.create({ id: 'outside', fileRef: 'outside.mp3' }),
    ];
    const group = TrackGroup.create({ id: 'g', trackIds: ['a', 'b'] });
    expect(TrackGroup.assignTag(tracks, group, 'tag', ['b']).map((track) => track.tagIds)).toEqual([
      [],
      ['tag'],
      [],
    ]);
    expect(() => TrackGroup.assignTag(tracks, group, 'tag', ['outside'])).toThrow();
  });

  it('rejects duplicate members and missing track references', () => {
    expect(() => TrackGroup.create({ id: 'g', trackIds: ['a', 'a'] })).toThrow();
    const group = TrackGroup.create({ id: 'g', trackIds: ['missing'] });
    expect(() => group.commonTagIds([])).toThrow();
  });
});

describe('tag filtering and single-file import', () => {
  it('matches AND semantics and returns a track only when every selected tag is present', () => {
    const tracks = [
      CatalogTrack.create({ id: 'a', fileRef: 'a.mp3' }).assignTag('x').assignTag('y'),
      CatalogTrack.create({ id: 'b', fileRef: 'b.mp3' }).assignTag('x'),
    ];
    expect(filterTracksByAllTags(tracks, ['x', 'y']).map((track) => track.id)).toEqual(['a']);
  });

  it('returns all tracks for an empty tag filter', () => {
    const tracks = [CatalogTrack.create({ id: 'a', fileRef: 'a.mp3' })];
    expect(filterTracksByAllTags(tracks, [])).toEqual(tracks);
  });

  it('imports one selected file as a new ungrouped track without tags or BPM', () => {
    const track = importTrack({ id: 'new', fileRef: 'new.mp3' });
    expect(track.groupId).toBeUndefined();
    expect(track.tagIds).toEqual([]);
    expect(track.bpm).toBeUndefined();
  });
});

describe('tapTempo', () => {
  it('calculates BPM from valid taps and resets after a long pause', () => {
    expect(tapTempo([0, 500, 1000])).toBe(120);
    expect(tapTempo([0, 500, 4501])).toBeUndefined();
  });

  it.each([
    [150, 400],
    [2500, 24],
    [3000, 20],
    [4000, 15],
  ])('calculates %i ms between taps as %i BPM', (interval, bpm) => {
    expect(tapTempo([0, interval])).toBe(bpm);
  });

  it('rejects intervals outside the supported tap range', () => {
    expect(tapTempo([0, 149])).toBeUndefined();
    expect(tapTempo([0, 4001])).toBeUndefined();
  });
});
