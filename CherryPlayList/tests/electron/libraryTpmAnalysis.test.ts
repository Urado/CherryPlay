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
let chosenDirectory = '';
jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => '') },
  BrowserWindow: { getFocusedWindow: () => undefined, getAllWindows: () => [] },
  dialog: { showOpenDialog: jest.fn() },
  ipcMain: {
    handle: jest.fn((name: string, handler: (...args: unknown[]) => Promise<unknown>) =>
      handlers.set(name, handler),
    ),
  },
}));

describe('TPM during library analysis', () => {
  let directory = '';
  const candidates = [
    { bpm: 120.2, timeSignature: '4/4', tpm: 30 },
    { bpm: 120.4, timeSignature: '3/4', tpm: 40 },
  ];
  beforeAll(() => {
    jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
    jest
      .spyOn(dialog, 'showOpenDialog')
      .mockImplementation(() => Promise.resolve({ canceled: false, filePaths: [chosenDirectory] }));
    registerLibraryHandlers();
  });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-tpm-analysis-'));
    chosenDirectory = directory;
    await writeFile(join(directory, 'song.wav'), 'audio');
    await writeFile(
      join(directory, 'library.json'),
      JSON.stringify({
        revision: 1,
        snapshot: {
          tracks: [{ id: 'song', fileRef: 'song.wav', fileRefs: ['song.wav'], tagIds: [] }],
          tags: [],
          groups: [],
        },
      }),
    );
    jest.mocked(analyzeTempo).mockResolvedValue(candidates);
    await handlers.get('library:chooseCatalog')?.();
  });
  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  test('stores TPM with each suggestion for a single track', async () => {
    const result = await handlers.get('library:analyzeAndStoreTempo')?.({}, { trackId: 'song' });
    expect(result).toMatchObject({
      success: true,
      data: {
        candidates: [
          { bpm: 120, timeSignature: '4/4', tpm: 30 },
          { bpm: 120, timeSignature: '3/4', tpm: 40 },
        ],
      },
    });
    const library = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(library.snapshot().tracks[0]).toMatchObject({
      tempoCandidates: [
        { bpm: 120, timeSignature: '4/4', tpm: 30 },
        { bpm: 120, timeSignature: '3/4', tpm: 40 },
      ],
    });
  });

  test('sets the primary TPM with BPM during batch analysis', async () => {
    const result = await handlers.get('library:analyzeMissingBpm')?.(
      { sender: { send: jest.fn() } },
      { jobId: 'batch-tpm' },
    );
    expect(result).toMatchObject({ success: true });
    const library = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(library.snapshot().tracks[0]).toMatchObject({
      bpm: 120,
      tpm: 30,
      tempoCandidates: [
        { bpm: 120, timeSignature: '4/4', tpm: 30 },
        { bpm: 120, timeSignature: '3/4', tpm: 40 },
      ],
    });
  });
});
