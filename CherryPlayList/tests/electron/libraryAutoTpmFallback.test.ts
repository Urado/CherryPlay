/** @jest-environment node */

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, dialog } from 'electron';

import { Library } from '../../Domains/Library/library';
import { FileLibraryRepository } from '../../Domains/Library/repository';
import { analyzeTempo } from '../../electron/audio/tempoAnalyzer';
import { registerLibraryHandlers } from '../../electron/ipc/library';

jest.mock('../../electron/audio/tempoAnalyzer', () => ({ analyzeTempo: jest.fn() }));

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
let directory = '';
jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => '') },
  BrowserWindow: { getFocusedWindow: () => undefined, getAllWindows: () => [] },
  dialog: { showOpenDialog: jest.fn() },
  ipcMain: {
    handle: jest.fn((name: string, handler: (...args: unknown[]) => Promise<unknown>) => {
      handlers.set(name, handler);
    }),
  },
}));

beforeAll(() => {
  jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
  jest
    .spyOn(dialog, 'showOpenDialog')
    .mockImplementation(() => Promise.resolve({ canceled: false, filePaths: [directory] }));
  registerLibraryHandlers();
});

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'cherryplay-auto-tpm-'));
  await writeFile(join(directory, 'track.wav'), 'audio');
  await writeFile(
    join(directory, 'library.json'),
    JSON.stringify({
      revision: 1,
      snapshot: {
        tracks: [{ id: 'track', fileRef: 'track.wav', tagIds: [], timeSignature: '3/4' }],
        tags: [],
        groups: [],
      },
    }),
  );
  jest.mocked(analyzeTempo).mockResolvedValue([{ bpm: 121, timeSignature: '4/4', tpm: 30 }]);
  await handlers.get('library:chooseCatalog')?.();
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

test('uses the primary TPM if no candidate matches the retained meter', async () => {
  const result = await handlers.get('library:analyzeMissingBpm')?.(
    { sender: { send: jest.fn() } },
    { jobId: 'auto-tpm' },
  );
  expect(result).toMatchObject({ success: true });
  const library = await Library.open(new FileLibraryRepository(), join(directory, 'library.json'));
  expect(library.tracks().find((track) => track.id === 'track')).toMatchObject({
    bpm: 121,
    timeSignature: '3/4',
    tpm: 30,
    tempoCandidates: [{ bpm: 121, timeSignature: '4/4', tpm: 30 }],
  });
});
