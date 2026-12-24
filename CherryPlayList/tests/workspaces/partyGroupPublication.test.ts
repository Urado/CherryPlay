import { DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS } from '../../src/core/types/project';
import { buildPlaylistForApiPayload } from '../../src/shared/streaming/buildPlaylistForApiPayload';
import { expandDisabledGroupTracks } from '../../src/shared/utils/partyGroupDisplay';

const items = [{
  id: 'outer', name: 'Outer', items: [
    { id: 'a', name: 'A', path: 'a.mp3', duration: 1 },
    { id: 'inner', name: 'Inner', items: [{ id: 'b', name: 'B', path: 'b.mp3', duration: 2 }] },
  ],
}];

const publish = (groupDisplayDepth: number, partyThemeId = 'basic') => buildPlaylistForApiPayload({
  streamingSource: 'cherryPlayPlayer',
  aimpPlaylistSnapshot: null,
  items,
  partyTrackDisplay: DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS,
  groupDisplayDepth,
  partyThemeId,
});

describe('published group depth', () => {
  it('promotes children in order and leaves project items untouched', () => {
    const result = publish(1);
    expect(result.items.map((item) => item.id)).toEqual(['a', 'inner']);
    expect(result.items.map((item) => item.displayOrder)).toEqual([0, 1]);
    expect(result.items[1].items?.[0].level).toBe(1);
    expect(items[0].items).toHaveLength(2);
  });

  it('flattens all groups at depth zero and keeps the spring tree intact', () => {
    expect(publish(0).items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(publish(0, 'spring-cross-step').items[0].id).toBe('outer');
  });

  it('keeps groups at the configured maximum depth', () => {
    const result = publish(2);
    expect(result.items.map((item) => item.id)).toEqual(['outer']);
    expect(result.items[0].items?.map((item) => item.id)).toEqual(['a', 'inner']);
    expect(result.items[0].items?.[1].items?.[0].level).toBe(2);
  });

  it('preserves disabled tracks when an ancestor group is hidden', () => {
    expect(expandDisabledGroupTracks(items, ['existing'], ['outer'])).toEqual(['existing', 'a', 'b']);
  });
});
