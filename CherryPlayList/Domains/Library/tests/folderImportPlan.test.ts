import { describe, expect, it } from 'vitest';

import { buildFolderImportPlan } from '../folderImportPlan';

describe('folder import plan', () => {
  it('uses every folder segment, including the selected root, and applies shared tags', () => {
    const plan = buildFolderImportPlan(
      'C:/Music',
      [
        { path: 'C:/Music/Tango/Slow/a.mp3', relativePath: 'Tango/Slow/a.mp3', contentHash: 'a' },
        { path: 'C:/Music/Tango/Fast/b.mp3', relativePath: 'Tango/Fast/b.mp3', contentHash: 'b' },
      ],
      ['Необработанные'],
    );

    expect(plan.tags.map((tag) => tag.name)).toEqual([
      'Music',
      'Tango',
      'Slow',
      'Fast',
      'Необработанные',
    ]);
    expect(plan.tracks.map((track) => track.tagNames)).toEqual([
      ['Music', 'Tango', 'Slow', 'Необработанные'],
      ['Music', 'Tango', 'Fast', 'Необработанные'],
    ]);
  });

  it('combines identical files from different folders into one track with both folder tags', () => {
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/Tango/a.mp3', relativePath: 'Tango/a.mp3', contentHash: 'same' },
      { path: 'C:/Music/Favorites/a-copy.mp3', relativePath: 'Favorites/a-copy.mp3', contentHash: 'same' },
    ]);

    expect(plan.tracks).toHaveLength(1);
    expect(plan.tracks[0].sourcePaths).toEqual([
      'C:/Music/Tango/a.mp3',
      'C:/Music/Favorites/a-copy.mp3',
    ]);
    expect(plan.tracks[0].tagNames).toEqual(['Music', 'Tango', 'Favorites']);
  });

  it('keeps files with different content as separate tracks', () => {
    const plan = buildFolderImportPlan('C:/Music', [
      { path: 'C:/Music/one/song.mp3', relativePath: 'one/song.mp3', contentHash: 'one' },
      { path: 'C:/Music/two/song.mp3', relativePath: 'two/song.mp3', contentHash: 'two' },
    ]);

    expect(plan.tracks).toHaveLength(2);
  });
});
