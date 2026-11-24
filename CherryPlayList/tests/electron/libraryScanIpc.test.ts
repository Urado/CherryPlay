/** @jest-environment node */

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { app, dialog, ipcMain } from 'electron';

import { FileLibraryRepository } from '../../Domains/Library/repository';
import { registerLibraryHandlers } from '../../electron/ipc/library';

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
let chosenDirectory = '';

jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => '') },
  BrowserWindow: { getFocusedWindow: () => undefined, getAllWindows: () => [] },
  dialog: {
    showOpenDialog: jest.fn(() => Promise.resolve({ canceled: false, filePaths: [] })),
  },
  ipcMain: {
    handle: jest.fn((channel: string, handler: (...args: unknown[]) => Promise<unknown>) => {
      handlers.set(channel, handler);
    }),
  },
}));

const responseData = <T>(response: unknown): T => {
  if (!response || typeof response !== 'object' || !('success' in response))
    throw new Error('Expected an IPC response');
  const result = response as { success: boolean; data?: T; error?: string };
  if (!result.success) throw new Error(result.error ?? 'IPC request failed');
  return result.data as T;
};

describe('Library root scan IPC', () => {
  let directory = '';
  let originalFile = '';
  let duplicateFile = '';

  beforeAll(() => {
    jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
    jest.spyOn(dialog, 'showOpenDialog').mockImplementation(() =>
      Promise.resolve({ canceled: false, filePaths: [chosenDirectory] }),
    );
    registerLibraryHandlers();
  });

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-library-scan-'));
    chosenDirectory = directory;
    originalFile = join(directory, 'Tango', 'song.mp3');
    duplicateFile = join(directory, 'Favorites', 'song-copy.mp3');
    await mkdir(join(directory, 'Tango'), { recursive: true });
    await mkdir(join(directory, 'Favorites'), { recursive: true });
    await writeFile(originalFile, 'identical audio bytes');
    await writeFile(duplicateFile, 'identical audio bytes');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  test('creates a portable catalog, previews existing files in place, applies once, and resolves playback path', async () => {
    const choose = handlers.get('library:chooseCatalog');
    const previewScan = handlers.get('library:previewScan');
    const applyScan = handlers.get('library:applyScan');
    const getSnapshot = handlers.get('library:getSnapshot');
    expect(choose).toBeDefined();
    expect(previewScan).toBeDefined();
    expect(applyScan).toBeDefined();
    expect(getSnapshot).toBeDefined();

    const chosen = responseData<{
      status: 'created' | 'already-exists';
      catalogRef: string;
      snapshot: { tracks: unknown[] };
    }>(await choose?.());
    expect(chosen.status).toBe('created');
    expect(chosen.snapshot.tracks).toHaveLength(0);

    const send = jest.fn();
    const preview = responseData<{
      plan: {
        tracks: Array<{ kind: string; fileRefs: string[]; contentHash: string }>;
      };
      fileCount: number;
      scanErrors: unknown[];
    }>(await previewScan?.({ sender: { send } }, { jobId: 'scan-1' }));

    expect(preview.fileCount).toBe(2);
    expect(preview.scanErrors).toEqual([]);
    expect(preview.plan.tracks).toHaveLength(1);
    expect(preview.plan.tracks[0]).toMatchObject({
      kind: 'new-track',
      contentHash: expect.any(String),
    });
    expect(new Set(preview.plan.tracks[0]?.fileRefs)).toEqual(
      new Set(['Tango/song.mp3', 'Favorites/song-copy.mp3']),
    );

    const repository = new FileLibraryRepository();
    const beforeApply = await repository.load(chosen.catalogRef);
    if (beforeApply.status !== 'found') throw new Error('Expected a created catalog');
    expect(beforeApply.snapshot.tracks).toHaveLength(0);
    expect(send).toHaveBeenCalledWith(
      'library:scanProgress',
      expect.objectContaining({ jobId: 'scan-1' }),
    );

    const applied = responseData<{ snapshot: { tracks: Array<{ id: string }> } }>(
      await applyScan?.({}, { plan: preview.plan, jobId: 'apply-1' }),
    );
    expect(applied.snapshot.tracks).toHaveLength(1);

    const persisted = await repository.load(chosen.catalogRef);
    if (persisted.status !== 'found') throw new Error('Expected a persisted catalog');
    const track = persisted.snapshot.tracks[0];
    if (!track) throw new Error('Expected one scanned track');
    expect(track.fileRefs).toEqual(expect.arrayContaining(['Tango/song.mp3', 'Favorites/song-copy.mp3']));
    expect(track.fileRef).not.toContain(':');
    expect(await readFile(originalFile, 'utf8')).toBe('identical audio bytes');
    expect(await readFile(duplicateFile, 'utf8')).toBe('identical audio bytes');
    expect((await readdir(directory)).sort()).toEqual(['Favorites', 'Tango', 'library.json']);

    const resolved = responseData<{
      tracks: Array<{ id: string; fileRefs: string[]; resolvedFilePath?: string | null }>;
    }>(await getSnapshot?.());
    const playableTrack = resolved.tracks.find((item) => item.id === track.id);
    if (!playableTrack) throw new Error('Expected the scanned track in the UI snapshot');
    expect(playableTrack.fileRefs).toEqual(expect.arrayContaining(['Tango/song.mp3', 'Favorites/song-copy.mp3']));
    expect(playableTrack.resolvedFilePath).toBe(resolve(directory, track.fileRef));

    const nextRevision = persisted.revision;
    const updated = await repository.save(
      chosen.catalogRef,
      {
        ...persisted.snapshot,
        tracks: [
          ...persisted.snapshot.tracks,
          { id: 'unavailable', fileRef: '', fileRefs: [], tagIds: [] },
        ],
      },
      nextRevision,
    );
    expect(updated.status).toBe('saved');
    const unavailable = responseData<{
      tracks: Array<{ id: string; resolvedFilePath?: string | null }>;
    }>(await getSnapshot?.());
    expect(unavailable.tracks.find((item) => item.id === 'unavailable')?.resolvedFilePath).toBeFalsy();

    const reopened = responseData<{ status: 'created' | 'already-exists' }>(await choose?.());
    expect(reopened.status).toBe('already-exists');
  });

  test('cancels a root scan through IPC without changing the catalog', async () => {
    const choose = handlers.get('library:chooseCatalog');
    const previewScan = handlers.get('library:previewScan');
    const cancelScan = handlers.get('library:cancelScan');
    expect(choose).toBeDefined();
    expect(previewScan).toBeDefined();
    expect(cancelScan).toBeDefined();

    const chosen = responseData<{
      catalogRef: string;
      snapshot: { tracks: unknown[] };
    }>(await choose?.());
    expect(chosen.snapshot.tracks).toHaveLength(0);

    const repository = new FileLibraryRepository();
    const before = await repository.load(chosen.catalogRef);
    if (before.status !== 'found') throw new Error('Expected a created catalog');

    const jobId = 'cancel-root-scan';
    let cancellationResult: unknown;
    const send = jest.fn((channel: string, payload: unknown) => {
      if (channel === 'library:scanProgress' && cancellationResult === undefined)
        cancellationResult = cancelScan?.({}, { jobId });
    });
    const preview = await previewScan?.({ sender: { send } }, { jobId });

    await expect(Promise.resolve(cancellationResult)).resolves.toMatchObject({
      success: true,
      data: { cancelled: true },
    });
    expect(send).toHaveBeenCalledWith(
      'library:scanProgress',
      expect.objectContaining({ jobId }),
    );
    expect(preview).toMatchObject({
      success: false,
      error: expect.stringMatching(/отмен|abort/i),
    });

    const after = await repository.load(chosen.catalogRef);
    if (after.status !== 'found') throw new Error('Expected the catalog to remain available');
    expect(after.snapshot).toEqual(before.snapshot);
  });
});
