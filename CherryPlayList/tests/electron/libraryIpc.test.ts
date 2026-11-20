/** @jest-environment node */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, dialog, ipcMain } from 'electron';

import { Library } from '../../Domains/Library/library';
import { FileLibraryRepository } from '../../Domains/Library/repository';
import { registerLibraryHandlers } from '../../electron/ipc/library';

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
let chosenDirectory = '';
let chosenFile = '';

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

describe('Library IPC persistence', () => {
  let directory = '';

  beforeAll(() => {
    jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
    jest.spyOn(dialog, 'showOpenDialog').mockImplementation(() =>
      Promise.resolve({
        canceled: false,
        filePaths: [chosenDirectory],
      }),
    );
    registerLibraryHandlers();
    const registeredHandlers = (ipcMain.handle as jest.Mock).mock.calls as Array<
      [string, (...args: unknown[]) => Promise<unknown>]
    >;
    for (const [channel, handler] of registeredHandlers) {
      handlers.set(channel, handler);
    }
  });

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-library-ipc-'));
    chosenDirectory = directory;
    chosenFile = join(directory, 'source.mp3');
    // The source is placed in a unique temporary directory owned by this test.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    await writeFile(chosenFile, 'audio bytes');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('imports once, persists the catalog, and restores it through a fresh domain instance', async () => {
    const choose = handlers.get('library:chooseCatalog');
    const importFile = handlers.get('library:importFile');
    expect(choose).toBeDefined();
    expect(importFile).toBeDefined();

    const selected = (await choose?.()) as {
      success: boolean;
      data: { snapshot: { tracks: Array<{ id: string; fileRef: string; sourceRef?: string }> } };
      error?: string;
    };
    if (!selected.success) throw new Error(selected.error ?? 'Library selection failed');
    expect(selected.data.snapshot.tracks).toHaveLength(0);

    const firstImport = (await importFile?.({}, { path: chosenFile })) as {
      success: boolean;
      data: { status: string; trackId: string; snapshot: { tracks: Array<{ id: string }> } };
    };
    const repeatedImport = (await importFile?.({}, { path: chosenFile })) as {
      success: boolean;
      data: { status: string; trackId: string; snapshot: { tracks: Array<{ id: string }> } };
    };

    expect(firstImport).toMatchObject({ success: true, data: { status: 'imported' } });
    expect(repeatedImport).toMatchObject({
      success: true,
      data: { status: 'already-imported', trackId: firstImport.data.trackId },
    });
    expect(firstImport.data.snapshot.tracks).toHaveLength(1);
    expect(repeatedImport.data.snapshot.tracks).toHaveLength(1);

    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    const tracks = reopened.tracks();
    expect(tracks).toHaveLength(1);
    const restoredTrack = tracks[0];
    if (!restoredTrack) throw new Error('Imported track was not restored');
    expect(restoredTrack.id).toBe(firstImport.data.trackId);
    expect(restoredTrack.fileRef.includes('source (2).mp3')).toBe(true);
    expect(restoredTrack.fileRef).not.toBe(chosenFile);
    expect(restoredTrack.bpm).toBeUndefined();
    // This file reference comes from the domain snapshot saved during the test.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    expect(await readFile(restoredTrack.fileRef, 'utf8')).toBe('audio bytes');
  });

  it('removes a tag assignment while keeping the tag in the saved catalog', async () => {
    const choose = handlers.get('library:chooseCatalog');
    const importFile = handlers.get('library:importFile');
    const createTag = handlers.get('library:createTag');
    const assignTag = handlers.get('library:assignTagToTrack');
    const removeTag = handlers.get('library:removeTagFromTrack');
    expect(removeTag).toBeDefined();
    await choose?.();
    const imported = (await importFile?.({}, { path: chosenFile })) as {
      data: { trackId: string };
    };
    const created = (await createTag?.({}, { name: 'Jazz', type: 'Обычный' })) as {
      data: { tags: Array<{ id: string; name: string }> };
    };
    const tagId = created.data.tags[0]?.id;
    if (!tagId) throw new Error('Tag was not created');
    await assignTag?.({}, { trackId: imported.data.trackId, tagId });
    const result = await removeTag?.({}, { trackId: imported.data.trackId, tagId });
    expect(result).toMatchObject({ success: true });
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.tags().map((tag) => tag.name)).toContain('Jazz');
    expect(reopened.tracks()[0]?.tagIds).not.toContain(tagId);
  });
});
