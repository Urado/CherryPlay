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
    snapshot: { tracks: Array<{ id: string; bpm?: number; timeSignature?: string }> };
    analyzed: number;
    errors: Array<{ trackId: string; path: string; error: string }>;
    cancelled: boolean;
  };
  error?: string;
};

const tracks = [
  { id: 'first', fileRef: 'first.wav', fileRefs: ['first.wav'], tagIds: [], timeSignature: '4/4' },
  {
    id: 'already-set',
    fileRef: 'already-set.wav',
    fileRefs: ['already-set.wav'],
    tagIds: [],
    bpm: 90,
    timeSignature: '3/4',
  },
  { id: 'missing-file', fileRef: 'missing-file.wav', fileRefs: ['missing-file.wav'], tagIds: [] },
  {
    id: 'indeterminate',
    fileRef: 'indeterminate.wav',
    fileRefs: ['indeterminate.wav'],
    tagIds: [],
  },
  { id: 'decode-error', fileRef: 'decode-error.wav', fileRefs: ['decode-error.wav'], tagIds: [] },
  { id: 'last', fileRef: 'last.wav', fileRefs: ['last.wav'], tagIds: [] },
];

const createCatalog = async (directory: string, unavailableTrack = false): Promise<void> => {
  const snapshotTracks = tracks.filter((track) => unavailableTrack || track.id !== 'missing-file');
  await Promise.all(
    snapshotTracks.map((track) => writeFile(join(directory, track.fileRef), `audio:${track.id}`)),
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

describe('library missing BPM analysis IPC', () => {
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
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-missing-bpm-'));
    chosenDirectory = directory;
    await createCatalog(directory);
    await handlers.get('library:chooseCatalog')?.();
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('analyzes only tracks without BPM, rounds and saves the first candidate, and continues after empty and failed analyses', async () => {
    jest.mocked(analyzeTempo).mockImplementation((filePath: string) => {
      if (filePath.endsWith('first.wav'))
        return Promise.resolve([{ bpm: 120.6, timeSignature: '6/8' }]);
      if (filePath.endsWith('indeterminate.wav')) return Promise.resolve([]);
      if (filePath.endsWith('decode-error.wav'))
        return Promise.reject(new Error('Audio decode failed'));
      return Promise.resolve([{ bpm: 101.4, timeSignature: '2/4' }]);
    });
    const progressEvents: unknown[] = [];
    const event = {
      sender: {
        send: jest.fn((_channel: string, progress: unknown) => progressEvents.push(progress)),
      },
    };
    const handler = handlers.get('library:analyzeMissingBpm');
    expect(handler).toBeDefined();

    const raw = await handler?.(event, { jobId: 'batch-one' });
    const result = readBatchResult(raw);

    expect(result.success).toBe(true);
    expect(analyzeTempo).toHaveBeenCalledTimes(4);
    const analyzedPaths = jest.mocked(analyzeTempo).mock.calls.map(([path]) => path);
    expect(analyzedPaths.map((path) => path.split(/[\\/]/).pop())).toEqual([
      'first.wav',
      'indeterminate.wav',
      'decode-error.wav',
      'last.wav',
    ]);
    expect(result.data?.analyzed).toBe(2);
    const missingFileError = result.data?.errors.find((error) => error.trackId === 'missing-file');
    const emptyResultError = result.data?.errors.find((error) => error.trackId === 'indeterminate');
    const decodeError = result.data?.errors.find((error) => error.trackId === 'decode-error');
    expect(missingFileError?.path).toContain('missing-file.wav');
    expect(missingFileError?.error).toBeTruthy();
    expect(emptyResultError?.error).toBeTruthy();
    expect(decodeError?.error).toContain('Audio decode failed');
    expect(result.data?.cancelled).toBe(false);
    expect(progressEvents.length).toBeGreaterThanOrEqual(4);
    expect(event.sender.send).toHaveBeenCalledWith(
      'library:bpmAnalysisProgress',
      expect.objectContaining({ jobId: 'batch-one', trackId: 'first' }),
    );

    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(
      reopened
        .tracks()
        .map((track) => ({ id: track.id, bpm: track.bpm, timeSignature: track.timeSignature })),
    ).toEqual([
      { id: 'first', bpm: 121, timeSignature: '4/4' },
      { id: 'already-set', bpm: 90, timeSignature: '3/4' },
      { id: 'missing-file', bpm: undefined, timeSignature: undefined },
      { id: 'indeterminate', bpm: undefined, timeSignature: undefined },
      { id: 'decode-error', bpm: undefined, timeSignature: undefined },
      { id: 'last', bpm: 101, timeSignature: '2/4' },
    ]);
  });

  it('reports unavailable audio as an error and continues through remaining tracks', async () => {
    await writeFile(join(directory, 'missing-file.wav'), 'audio:missing-file');
    await rm(join(directory, 'first.wav'));
    jest.mocked(analyzeTempo).mockResolvedValue([{ bpm: 118.8, timeSignature: '4/4' }]);
    const handler = handlers.get('library:analyzeMissingBpm');
    expect(handler).toBeDefined();

    const result = readBatchResult(
      await handler?.({ sender: { send: jest.fn() } }, { jobId: 'missing-file' }),
    );

    expect(result.success).toBe(true);
    const missingAudioError = result.data?.errors.find((error) => error.trackId === 'first');
    expect(missingAudioError?.path).toContain('first.wav');
    expect(missingAudioError?.error).toBeTruthy();
    expect(result.data?.analyzed).toBe(4);
    expect(analyzeTempo).toHaveBeenCalledTimes(4);
  });

  it('does not overwrite a BPM added while analysis is running', async () => {
    let resolveAnalysis:
      | ((value: Array<{ bpm: number; timeSignature: string }>) => void)
      | undefined;
    let notifyAnalyzerStarted: (() => void) | undefined;
    const analyzerStarted = new Promise<void>((resolve) => {
      notifyAnalyzerStarted = resolve;
    });
    jest.mocked(analyzeTempo).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAnalysis = resolve;
          notifyAnalyzerStarted?.();
        }),
    );
    const handler = handlers.get('library:analyzeMissingBpm');
    expect(handler).toBeDefined();

    const batchPromise = handler?.({ sender: { send: jest.fn() } }, { jobId: 'race' });
    await analyzerStarted;
    const setBpm = handlers.get('library:setBpm');
    expect(setBpm).toBeDefined();
    await setBpm?.({}, { trackId: 'first', bpm: 77 });
    resolveAnalysis?.([{ bpm: 129.5, timeSignature: '4/4' }]);
    const result = readBatchResult(await batchPromise);

    expect(result.success).toBe(true);
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.tracks().find((track) => track.id === 'first')).toMatchObject({
      bpm: 77,
      timeSignature: '4/4',
    });
  });

  it('cancels an active analysis and leaves later tracks untouched', async () => {
    let resolveAnalysis:
      | ((value: Array<{ bpm: number; timeSignature: string }>) => void)
      | undefined;
    let notifyAnalyzerStarted: (() => void) | undefined;
    const analyzerStarted = new Promise<void>((resolve) => {
      notifyAnalyzerStarted = resolve;
    });
    jest.mocked(analyzeTempo).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAnalysis = resolve;
          notifyAnalyzerStarted?.();
        }),
    );
    const handler = handlers.get('library:analyzeMissingBpm');
    const cancel = handlers.get('library:cancelBpmAnalysis');
    expect(handler).toBeDefined();
    expect(cancel).toBeDefined();

    const batchPromise = handler?.({ sender: { send: jest.fn() } }, { jobId: 'cancel-me' });
    await analyzerStarted;
    const cancellation = await cancel?.({}, { jobId: 'cancel-me' });
    resolveAnalysis?.([{ bpm: 122, timeSignature: '4/4' }]);
    const result = readBatchResult(await batchPromise);

    expect(cancellation).toMatchObject({ success: true, data: { cancelled: true } });
    expect(result.success).toBe(true);
    expect(result.data?.cancelled).toBe(true);
    expect(analyzeTempo).toHaveBeenCalledTimes(1);
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.tracks().find((track) => track.id === 'last')?.bpm).toBeUndefined();
  });
});
