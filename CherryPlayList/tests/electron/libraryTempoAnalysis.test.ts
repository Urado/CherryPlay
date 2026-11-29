/** @jest-environment node */

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, dialog, ipcMain } from 'electron';

import { Library } from '../../Domains/Library/library';
import { FileLibraryRepository } from '../../Domains/Library/repository';
import { analyzeTempo } from '../../electron/audio/tempoAnalyzer';
import { registerLibraryHandlers } from '../../electron/ipc/library';

jest.mock('../../electron/audio/tempoAnalyzer', () => ({
  analyzeTempo: jest.fn(),
}));

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
const isFailure = (value: unknown): value is { success: false; error: string } =>
  typeof value === 'object' &&
  value !== null &&
  'success' in value &&
  value.success === false &&
  'error' in value &&
  typeof value.error === 'string';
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

describe('library tempo analysis IPC', () => {
  let directory = '';

  beforeAll(() => {
    jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
    jest
      .spyOn(dialog, 'showOpenDialog')
      .mockImplementation(() => Promise.resolve({ canceled: false, filePaths: [chosenDirectory] }));
    registerLibraryHandlers();
    const registeredHandlers = (ipcMain.handle as jest.Mock).mock.calls as Array<
      [string, (...args: unknown[]) => Promise<unknown>]
    >;
    for (const [channel, handler] of registeredHandlers) handlers.set(channel, handler);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-tempo-ipc-'));
    chosenDirectory = directory;
    chosenFile = join(directory, 'source.mp3');
    await writeFile(chosenFile, 'audio bytes');
    await handlers.get('library:chooseCatalog')?.();
    await handlers.get('library:importFile')?.({}, { path: chosenFile });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('returns ranked candidates for the resolved track file without saving them', async () => {
    const candidates = [
      { bpm: 126, timeSignature: '4/4' },
      { bpm: 63, timeSignature: '2/4' },
    ];
    jest.mocked(analyzeTempo).mockResolvedValue(candidates);
    const imported = (await handlers.get('library:getSnapshot')?.()) as {
      data: {
        tracks: Array<{
          id: string;
          resolvedFilePath: string | null;
          bpm?: number;
          timeSignature?: string;
        }>;
      };
    };
    const track = imported.data.tracks[0];
    if (!track) throw new Error('Imported track was not restored');

    const result = await handlers.get('library:analyzeTempo')?.({}, { trackId: track.id });

    expect(track.resolvedFilePath).toBeTruthy();
    expect(analyzeTempo).toHaveBeenCalledWith(track.resolvedFilePath);
    expect(result).toMatchObject({ success: true, data: candidates });
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.tracks()[0]).toMatchObject({ bpm: undefined, timeSignature: undefined });
  });

  it('returns a useful error when the track has no available audio file', async () => {
    const imported = (await handlers.get('library:getSnapshot')?.()) as {
      data: { tracks: Array<{ id: string; resolvedFilePath: string | null }> };
    };
    const track = imported.data.tracks[0];
    if (!track) throw new Error('Imported track was not restored');
    if (!track.resolvedFilePath) throw new Error('Imported track has no resolved file path');
    await rm(track.resolvedFilePath, { force: true });

    const result = await handlers.get('library:analyzeTempo')?.({}, { trackId: track.id });

    expect(isFailure(result)).toBe(true);
    if (!isFailure(result)) throw new Error('Expected a failure response');
    expect(result.error).toMatch(/audio|file|файл/i);
    expect(analyzeTempo).not.toHaveBeenCalled();
  });

  it('returns analyzer failures as useful errors', async () => {
    jest.mocked(analyzeTempo).mockRejectedValue(new Error('Audio decode failed'));
    const imported = (await handlers.get('library:getSnapshot')?.()) as {
      data: { tracks: Array<{ id: string }> };
    };
    const track = imported.data.tracks[0];
    if (!track) throw new Error('Imported track was not restored');

    const result = await handlers.get('library:analyzeTempo')?.({}, { trackId: track.id });

    expect(isFailure(result)).toBe(true);
    if (!isFailure(result)) throw new Error('Expected a failure response');
    expect(result.error).toContain('Audio decode failed');
  });
});
