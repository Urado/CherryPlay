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

type BatchResult = {
  success: boolean;
  data?: {
    analyzed: number;
  };
};

const tracks = [
  {
    id: 'matching-meter',
    fileRef: 'matching-meter.wav',
    fileRefs: ['matching-meter.wav'],
    tagIds: [],
    timeSignature: '3/4',
  },
  {
    id: 'no-matching-meter',
    fileRef: 'no-matching-meter.wav',
    fileRefs: ['no-matching-meter.wav'],
    tagIds: [],
    timeSignature: '3/4',
  },
];

const createCatalog = async (directory: string): Promise<void> => {
  await Promise.all(
    tracks.map((track) => writeFile(join(directory, track.fileRef), `audio:${track.id}`)),
  );
  await writeFile(
    join(directory, 'library.json'),
    JSON.stringify({ revision: 1, snapshot: { tracks, tags: [], groups: [] } }),
  );
};

const readBatchResult = (value: unknown): BatchResult => {
  if (typeof value !== 'object' || value === null || !('success' in value))
    throw new Error('Batch handler returned an invalid response');
  return value as BatchResult;
};

describe('library missing BPM TPM meter matching', () => {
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
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-missing-bpm-tpm-'));
    chosenDirectory = directory;
    await createCatalog(directory);
    await handlers.get('library:chooseCatalog')?.();
    jest.mocked(analyzeTempo).mockImplementation((filePath: string) =>
      Promise.resolve(
        filePath.split(/[\\\\/]/).pop() === 'matching-meter.wav'
          ? [
              { bpm: 120, timeSignature: '4/4', tpm: 30 },
              { bpm: 120, timeSignature: '3/4', tpm: 40 },
            ]
          : [{ bpm: 121, timeSignature: '4/4', tpm: 30 }],
      ),
    );
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  const analyzeAndReopen = async () => {
    const handler = handlers.get('library:analyzeMissingBpm');
    expect(handler).toBeDefined();
    const result = readBatchResult(
      await handler?.({ sender: { send: jest.fn() } }, { jobId: 'meter-match' }),
    );
    expect(result.success).toBe(true);
    expect(result.data?.analyzed).toBe(2);
    return Library.open(new FileLibraryRepository(), join(directory, 'library.json'));
  };

  it('applies TPM from the candidate matching the retained meter and applied BPM, while saving all candidates', async () => {
    const reopened = await analyzeAndReopen();

    expect(reopened.tracks().find((track) => track.id === 'matching-meter')).toMatchObject({
      bpm: 120,
      timeSignature: '3/4',
      tpm: 40,
      tempoCandidates: [
        { bpm: 120, timeSignature: '4/4', tpm: 30 },
        { bpm: 120, timeSignature: '3/4', tpm: 40 },
      ],
    });
  });

  it('uses the primary TPM when no candidate matches the retained meter', async () => {
    const reopened = await analyzeAndReopen();

    expect(reopened.tracks().find((track) => track.id === 'no-matching-meter')).toMatchObject({
      bpm: 121,
      timeSignature: '3/4',
      tempoCandidates: [{ bpm: 121, timeSignature: '4/4', tpm: 30 }],
    });
    expect(reopened.tracks().find((track) => track.id === 'no-matching-meter')?.tpm).toBe(30);
  });
});
