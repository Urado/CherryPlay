import { describe, expect, it, vi } from 'vitest';

import { TagType } from '..';
import { LibraryApplication } from '../application';
import type { LibraryRepository, LibrarySnapshot } from '../contracts';
import type { LibraryFileStore } from '../contracts';
import { InMemoryLibraryRepository } from '../repository';

type ScanFile = {
  path: string;
  relativePath: string;
  contentHash: string;
};

type ScanChange = {
  kind: 'new-track' | 'attach-path' | 'changed-path';
  fileRefs: string[];
  contentHash: string;
  tagNames: string[];
  existingTrackId?: string;
  previousContentHash?: string;
  resolution?: 'new-track' | 'same-track';
};

type SnapshotWithPaths = Omit<LibrarySnapshot, 'tracks'> & {
  tracks: Array<LibrarySnapshot['tracks'][number] & { fileRefs: string[]; contentHash?: string }>;
};

type ScanPlan = {
  tracks: ScanChange[];
  tags: Array<{ name: string; type: string }>;
};

const callApplication = async <T>(
  application: LibraryApplication,
  operationName: 'previewLibraryScan' | 'applyLibraryScan',
  args: unknown[],
): Promise<T> => {
  const operation: unknown = Reflect.get(application, operationName);
  expect(typeof operation).toBe('function');
  return (await Reflect.apply(
    operation as (...values: unknown[]) => Promise<unknown>,
    application,
    args,
  )) as T;
};

const preview = (application: LibraryApplication, files: ScanFile[]) =>
  callApplication<ScanPlan>(application, 'previewLibraryScan', [files]);

const apply = (application: LibraryApplication, plan: ScanPlan) =>
  callApplication<void>(application, 'applyLibraryScan', [plan]);

const readSnapshot = async (repository: LibraryRepository, catalogRef: string) => {
  const loaded = await repository.load(catalogRef);
  if (loaded.status !== 'found') throw new Error('Expected a persisted library snapshot');
  return loaded.snapshot;
};

const makeFileStore = () =>
  ({
    contentHash: vi.fn(async () => 'unused'),
    copyToLibrary: vi.fn(async () => ({
      status: 'error' as const,
      error: new Error('Unexpected copy'),
    })),
    removeFromLibrary: vi.fn(async () => undefined),
  }) satisfies LibraryFileStore;

describe('existing-folder library scans', () => {
  it('previews before saving and registers identical files at multiple relative paths as one track', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = makeFileStore();
    const application = new LibraryApplication(repository, 'C:/Music/library.json', files);
    const scannedFiles: ScanFile[] = [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'sha256:same',
      },
      {
        path: 'C:/Music/House/other.mp3',
        relativePath: 'House/other.mp3',
        contentHash: 'sha256:different',
      },
    ];

    const plan = await preview(application, scannedFiles);
    expect(await repository.load('C:/Music/library.json')).toEqual({ status: 'not-found' });
    expect(plan.tracks).toHaveLength(2);

    const duplicate = plan.tracks.find((track) => track.contentHash === 'sha256:same');
    if (!duplicate) throw new Error('Expected a planned track for identical files');
    expect(duplicate.kind).toBe('new-track');
    expect(new Set(duplicate.fileRefs)).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );
    expect(duplicate.tagNames).toEqual(['Music', 'Tango', 'Favorites']);

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    expect(snapshot.tracks).toHaveLength(2);
    const sameTrack = snapshot.tracks.find((track) => track.contentHash === 'sha256:same');
    if (!sameTrack) throw new Error('Expected the duplicate files to be registered as one track');
    expect(['Tango/song.mp3', 'Favorites/song-copy.mp3']).toContain(sameTrack.fileRef);
    expect(new Set(Reflect.get(sameTrack, 'fileRefs'))).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );
    expect(Reflect.get(sameTrack, 'contentHash')).toBe('sha256:same');
    expect(files.copyToLibrary).not.toHaveBeenCalled();
  });

  it('does not suggest a removed folder tag again for an unchanged path', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const scannedFiles: ScanFile[] = [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
    ];

    await apply(application, await preview(application, scannedFiles));
    let snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const track = snapshot.tracks[0];
    const tango = snapshot.tags.find((tag) => tag.name === 'Tango');
    if (!track || !tango) throw new Error('Expected an imported track and folder tag');

    await application.removeTagFromTrack(track.id, tango.id);
    const repeatedPlan = await preview(application, scannedFiles);

    expect(repeatedPlan.tracks).toEqual([]);
    snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    expect(snapshot.tracks[0]?.tagIds).not.toContain(tango.id);
  });

  it('attaches a new same-content path and applies only the edited tag suggestions', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = makeFileStore();
    const application = new LibraryApplication(repository, 'C:/Music/library.json', files);
    const originalFiles: ScanFile[] = [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
    ];

    const initialPlan = await preview(application, originalFiles);
    const initialTrack = initialPlan.tracks[0];
    if (!initialTrack) throw new Error('Expected an initial track');
    initialTrack.tagNames = initialTrack.tagNames.filter((name) => name !== 'Music');
    await apply(application, initialPlan);
    let snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const track = snapshot.tracks[0];
    const tango = snapshot.tags.find((tag) => tag.name === 'Tango');
    if (!track || !tango) throw new Error('Expected an imported track and folder tag');
    await application.setBpmFromTaps(track.id, [0, 500]);
    await application.removeTagFromTrack(track.id, tango.id);
    const tag = await application.createTag('Waltz', TagType.Ordinary);
    await application.assignTagToTrack(track.id, tag.id);

    const plan = await preview(application, [
      ...originalFiles,
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'sha256:same',
      },
    ]);
    expect(plan.tracks).toHaveLength(1);
    const change = plan.tracks[0];
    if (!change) throw new Error('Expected an added path');
    expect(change.kind).toBe('attach-path');
    expect(change.existingTrackId).toBe(track.id);
    expect(new Set(change.fileRefs)).toEqual(new Set(['Favorites/song-copy.mp3']));
    expect(change.tagNames).toContain('Favorites');
    change.tagNames = change.tagNames.filter((name) => name !== 'Favorites');

    await apply(application, plan);
    snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const updatedTrack = snapshot.tracks.find((item) => item.id === track.id);
    if (!updatedTrack) throw new Error('Expected the original track to remain');
    expect(new Set(Reflect.get(updatedTrack, 'fileRefs'))).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );
    expect(updatedTrack.bpm).toBe(120);
    expect(updatedTrack.tagIds).toEqual([tag.id]);
    expect(files.copyToLibrary).not.toHaveBeenCalled();
  });

  it('attaches a moved same-content path when the old path is absent from the rescan', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = makeFileStore();
    const application = new LibraryApplication(repository, 'C:/Music/library.json', files);
    const originalFiles: ScanFile[] = [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
    ];

    await apply(application, await preview(application, originalFiles));
    const originalSnapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const originalTrack = originalSnapshot.tracks[0];
    const originalTag = originalSnapshot.tags.find((tag) => tag.name === 'Tango');
    if (!originalTrack || !originalTag)
      throw new Error('Expected an initial track with a folder tag');

    await application.setBpmFromTaps(originalTrack.id, [0, 500]);
    const manuallyAssignedTag = await application.createTag('Waltz', TagType.Ordinary);
    await application.assignTagToTrack(originalTrack.id, manuallyAssignedTag.id);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'sha256:same',
      },
    ]);
    expect(plan.tracks).toHaveLength(1);
    const change = plan.tracks[0];
    if (!change) throw new Error('Expected the moved file path to be attached');
    expect(change.kind).toBe('attach-path');
    expect(change.existingTrackId).toBe(originalTrack.id);
    expect(new Set(change.fileRefs)).toEqual(new Set(['Favorites/song-copy.mp3']));

    await apply(application, plan);
    const updated = await readSnapshot(repository, 'C:/Music/library.json');
    expect(updated.tracks).toHaveLength(1);
    const updatedTrack = updated.tracks[0];
    if (!updatedTrack) throw new Error('Expected the original track to remain');
    expect(updatedTrack.id).toBe(originalTrack.id);
    expect(updatedTrack.fileRef).toBe('Favorites/song-copy.mp3');
    expect(updatedTrack.bpm).toBe(120);
    expect(updatedTrack.tagIds).toEqual(
      expect.arrayContaining([originalTag.id, manuallyAssignedTag.id]),
    );
    expect(new Set(Reflect.get(updatedTrack, 'fileRefs'))).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );
    expect(files.copyToLibrary).not.toHaveBeenCalled();
  });

  it('keeps missing paths and their track metadata when a rescan finds no files', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const initialPlan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
    ]);
    await apply(application, initialPlan);
    const before = await readSnapshot(repository, 'C:/Music/library.json');

    expect((await preview(application, [])).tracks).toEqual([]);
    expect(await readSnapshot(repository, 'C:/Music/library.json')).toEqual(before);
  });

  it('reports changed content and defaults to a new track without losing the prior record', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const existingSnapshot: SnapshotWithPaths = {
      tracks: [
        {
          id: 'existing',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3'],
          contentHash: 'sha256:old',
          tagIds: ['tag'],
          bpm: 120,
        },
      ],
      tags: [{ id: 'tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    expect(plan.tracks).toHaveLength(1);
    const conflict = plan.tracks[0];
    if (!conflict) throw new Error('Expected changed-path conflict');
    expect(conflict.kind).toBe('changed-path');
    expect(conflict.existingTrackId).toBe('existing');
    expect(conflict.previousContentHash).toBe('sha256:old');
    expect(conflict.resolution).toBe('new-track');

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    expect(snapshot.tracks).toHaveLength(2);
    expect(snapshot.tracks.find((track) => track.id === 'existing')).toMatchObject({
      fileRefs: [],
      tagIds: ['tag'],
      bpm: 120,
    });
    expect(snapshot.tracks.find((track) => track.contentHash === 'sha256:new')).toMatchObject({
      fileRefs: ['Tango/song.mp3'],
    });
  });

  it('can keep the track identity for a changed path while preserving its tags and BPM', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const existingSnapshot: SnapshotWithPaths = {
      tracks: [
        {
          id: 'existing',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3'],
          contentHash: 'sha256:old',
          tagIds: ['tag'],
          bpm: 128,
        },
      ],
      tags: [{ id: 'tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    const conflict = plan.tracks[0];
    if (!conflict) throw new Error('Expected changed-path conflict');
    conflict.tagNames = [];
    conflict.resolution = 'same-track';

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');

    expect(snapshot.tracks).toHaveLength(1);
    expect(snapshot.tracks[0]).toMatchObject({
      id: 'existing',
      fileRefs: ['Tango/song.mp3'],
      contentHash: 'sha256:new',
      tagIds: ['tag'],
      bpm: 128,
    });
  });

  it('rejects a relative path that traverses outside the selected catalog root', async () => {
    const application = new LibraryApplication(
      new InMemoryLibraryRepository(),
      'C:/Music/library.json',
      makeFileStore(),
    );

    await expect(
      preview(application, [
        {
          path: 'C:/Music/../outside.mp3',
          relativePath: '../outside.mp3',
          contentHash: 'sha256:outside',
        },
      ]),
    ).rejects.toThrow();
  });

  it('rejects a file path that does not match its relative path under the catalog root', async () => {
    const application = new LibraryApplication(
      new InMemoryLibraryRepository(),
      'C:/Music/library.json',
      makeFileStore(),
    );

    await expect(
      preview(application, [
        {
          path: 'C:/Outside/outside.mp3',
          relativePath: 'Tango/outside.mp3',
          contentHash: 'sha256:mismatch',
        },
      ]),
    ).rejects.toThrow();
  });

  it('moves the primary path to a surviving path when changed content becomes a new track', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const existingSnapshot: SnapshotWithPaths = {
      tracks: [
        {
          id: 'existing',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3', 'Favorites/backup.mp3'],
          contentHash: 'sha256:old',
          tagIds: ['tag'],
          bpm: 120,
        },
      ],
      tags: [{ id: 'tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    const conflict = plan.tracks[0];
    if (!conflict) throw new Error('Expected changed-path conflict');
    expect(conflict.kind).toBe('changed-path');
    conflict.resolution = 'new-track';

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const originalTrack = snapshot.tracks.find((track) => track.id === 'existing');
    if (!originalTrack) throw new Error('Expected the existing track to remain');
    expect(originalTrack.fileRef).toBe('Favorites/backup.mp3');
    expect(new Set(Reflect.get(originalTrack, 'fileRefs'))).toEqual(
      new Set(['Favorites/backup.mp3']),
    );
  });

  it('clears the active primary path when changed content releases the last path', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const existingSnapshot: SnapshotWithPaths = {
      tracks: [
        {
          id: 'existing',
          fileRef: 'Tango/song.mp3',
          fileRefs: ['Tango/song.mp3'],
          contentHash: 'sha256:old',
          tagIds: ['tag'],
          bpm: 120,
        },
      ],
      tags: [{ id: 'tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    const conflict = plan.tracks[0];
    if (!conflict) throw new Error('Expected changed-path conflict');
    conflict.resolution = 'new-track';

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const originalTrack = snapshot.tracks.find((track) => track.id === 'existing');
    if (!originalTrack) throw new Error('Expected the existing track to remain');
    expect(originalTrack.fileRef).toBe('');
    expect(Reflect.get(originalTrack, 'fileRefs')).toEqual([]);
  });

  it('applies selected folder tags for same-track conflicts while preserving existing metadata', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const existingSnapshot: SnapshotWithPaths = {
      tracks: [
        {
          id: 'existing',
          fileRef: 'Tango/NewGenre/song.mp3',
          fileRefs: ['Tango/NewGenre/song.mp3'],
          contentHash: 'sha256:old',
          tagIds: ['existing-tag'],
          bpm: 128,
        },
      ],
      tags: [{ id: 'existing-tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/NewGenre/song.mp3',
        relativePath: 'Tango/NewGenre/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    const conflict = plan.tracks[0];
    if (!conflict) throw new Error('Expected changed-path conflict');
    expect(conflict.kind).toBe('changed-path');
    expect(conflict.tagNames).toContain('NewGenre');
    conflict.tagNames = conflict.tagNames.filter((name) => name === 'NewGenre');
    conflict.resolution = 'same-track';

    await apply(application, plan);
    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    const updatedTrack = snapshot.tracks.find((track) => track.id === 'existing');
    if (!updatedTrack) throw new Error('Expected the existing track to remain');
    const newGenre = snapshot.tags.find((tag) => tag.name === 'NewGenre');
    if (!newGenre) throw new Error('Expected the selected folder tag to be created');
    expect(updatedTrack.bpm).toBe(128);
    expect(updatedTrack.tagIds).toEqual(expect.arrayContaining(['existing-tag', newGenre.id]));
  });

  it('migrates a legacy absolute file reference during a same-file rescan', async () => {
    const repository = new InMemoryLibraryRepository();
    const files = makeFileStore();
    const existingSnapshot: LibrarySnapshot = {
      tracks: [
        {
          id: 'legacy',
          fileRef: 'C:/Music/Tango/song.mp3',
          sourceRef: 'C:/Source/song.mp3',
          sourceRefs: ['C:/Source/alternate-song.mp3'],
          tagIds: ['legacy-tag'],
          bpm: 124,
        },
      ],
      tags: [{ id: 'legacy-tag', name: 'Waltz', type: 'Обычный' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);
    const application = new LibraryApplication(repository, 'C:/Music/library.json', files);

    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:same',
      },
    ]);
    await apply(application, plan);

    const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
    expect(snapshot.tracks).toHaveLength(1);
    expect(snapshot.tracks[0]).toMatchObject({
      id: 'legacy',
      fileRefs: ['Tango/song.mp3'],
      contentHash: 'sha256:same',
      sourceRef: 'C:/Source/song.mp3',
      sourceRefs: ['C:/Source/alternate-song.mp3'],
      tagIds: ['legacy-tag'],
      bpm: 124,
    });
    expect(files.copyToLibrary).not.toHaveBeenCalled();
  });

  it('rejects a tampered scan plan with paths outside the catalog and leaves it unchanged', async () => {
    const repository = new InMemoryLibraryRepository();
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
    ]);
    const change = plan.tracks[0];
    if (!change) throw new Error('Expected a valid new-track plan');
    expect(change.kind).toBe('new-track');
    change.fileRefs.push('../outside.mp3', 'C:/Outside/outside.mp3');

    await expect(apply(application, plan)).rejects.toThrow();
    expect(await repository.load('C:/Music/library.json')).toEqual({ status: 'not-found' });
  });

  it('groups a changed path with same-content copies regardless of scan order', async () => {
    const fileInputs: ScanFile[] = [
      {
        path: 'C:/Music/Tango/song.mp3',
        relativePath: 'Tango/song.mp3',
        contentHash: 'sha256:new',
      },
      {
        path: 'C:/Music/Favorites/song-copy.mp3',
        relativePath: 'Favorites/song-copy.mp3',
        contentHash: 'sha256:new',
      },
    ];

    for (const orderedFiles of [fileInputs, [...fileInputs].reverse()]) {
      const repository = new InMemoryLibraryRepository();
      const existingSnapshot: SnapshotWithPaths = {
        tracks: [
          {
            id: 'existing',
            fileRef: 'Tango/song.mp3',
            fileRefs: ['Tango/song.mp3'],
            contentHash: 'sha256:old',
            tagIds: ['tag'],
            bpm: 120,
          },
        ],
        tags: [{ id: 'tag', name: 'Waltz', type: 'Обычный' }],
        groups: [],
      };
      await repository.save('C:/Music/library.json', existingSnapshot, 0);
      const application = new LibraryApplication(
        repository,
        'C:/Music/library.json',
        makeFileStore(),
      );

      const plan = await preview(application, orderedFiles);
      expect(plan.tracks).toHaveLength(1);
      const conflict = plan.tracks[0];
      if (!conflict) throw new Error('Expected a grouped changed-path plan');
      expect(conflict.kind).toBe('changed-path');
      expect(conflict.existingTrackId).toBe('existing');
      expect(new Set(conflict.fileRefs)).toEqual(
        new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
      );

      await apply(application, plan);
      const snapshot = await readSnapshot(repository, 'C:/Music/library.json');
      expect(snapshot.tracks).toHaveLength(2);
      const oldTrack = snapshot.tracks.find((track) => track.id === 'existing');
      const newTrack = snapshot.tracks.find((track) => track.contentHash === 'sha256:new');
      if (!oldTrack || !newTrack) throw new Error('Expected old and new track records');
      expect(Reflect.get(oldTrack, 'fileRefs')).toEqual([]);
      expect(oldTrack.tagIds).toEqual(['tag']);
      expect(oldTrack.bpm).toBe(120);
      expect(new Set(Reflect.get(newTrack, 'fileRefs'))).toEqual(
        new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
      );
    }
  });

  it('deduplicates folder tag suggestions by name and preserves an existing tag type', async () => {
    const repository = new InMemoryLibraryRepository();
    const existingSnapshot: LibrarySnapshot = {
      tracks: [],
      tags: [{ id: 'existing-tango', name: 'Tango', type: 'Танец' }],
      groups: [],
    };
    await repository.save('C:/Music/library.json', existingSnapshot, 0);
    const application = new LibraryApplication(
      repository,
      'C:/Music/library.json',
      makeFileStore(),
    );
    const plan = await preview(application, [
      {
        path: 'C:/Music/Tango/one.mp3',
        relativePath: 'Tango/one.mp3',
        contentHash: 'sha256:one',
      },
      {
        path: 'C:/Music/tango/two.mp3',
        relativePath: 'tango/two.mp3',
        contentHash: 'sha256:two',
      },
    ]);

    expect(plan.tags.filter((tag) => tag.name.toLocaleLowerCase() === 'tango')).toHaveLength(1);
    expect(plan.tags.find((tag) => tag.name.toLocaleLowerCase() === 'tango')?.type).toBe('Танец');
  });
});
