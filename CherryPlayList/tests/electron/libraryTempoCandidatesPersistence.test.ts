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
    handle: jest.fn((channel: string, handler: (...args: unknown[]) => Promise<unknown>) =>
      handlers.set(channel, handler),
    ),
  },
}));

const rawCandidates = [
  { bpm: 120.2, timeSignature: '4/4' },
  { bpm: 60.5, timeSignature: '3/4' },
  { bpm: 120.3, timeSignature: '2/4' },
  { bpm: 80.4, timeSignature: '6/8' },
  { bpm: 180.8, timeSignature: '7/4' },
];
const savedCandidates = [
  { bpm: 120, timeSignature: '4/4' },
  { bpm: 61, timeSignature: '3/4' },
  { bpm: 120, timeSignature: '2/4' },
  { bpm: 80, timeSignature: '6/8' },
  { bpm: 181, timeSignature: '7/4' },
];

describe('persisted tempo suggestions', () => {
  let directory = '';

  beforeAll(() => {
    jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
    jest
      .spyOn(dialog, 'showOpenDialog')
      .mockImplementation(() => Promise.resolve({ canceled: false, filePaths: [chosenDirectory] }));
    registerLibraryHandlers();
  });

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cherryplay-tempo-suggestions-'));
    chosenDirectory = directory;
    await writeFile(join(directory, 'track.wav'), 'audio');
    await writeFile(
      join(directory, 'library.json'),
      JSON.stringify({
        revision: 1,
        snapshot: {
          tracks: [
            {
              id: 'track',
              fileRef: 'track.wav',
              fileRefs: ['track.wav'],
              tagIds: [],
              timeSignature: '3/4',
            },
          ],
          tags: [],
          groups: [],
        },
      }),
    );
    jest.mocked(analyzeTempo).mockResolvedValue(rawCandidates);
    await handlers.get('library:chooseCatalog')?.();
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  test('stores the five ordered suggestions on individual analysis without selecting a BPM', async () => {
    const handler = handlers.get('library:analyzeAndStoreTempo');
    expect(handler).toBeDefined();
    const result = await handler?.({}, { trackId: 'track' });
    expect(result).toMatchObject({ success: true, data: { candidates: savedCandidates } });
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.snapshot().tracks[0]).toMatchObject({
      id: 'track',
      timeSignature: '3/4',
      tempoCandidates: savedCandidates,
    });
    expect(reopened.snapshot().tracks[0]?.bpm).toBeUndefined();
  });

  test('stores all suggestions while automatically applying the first BPM', async () => {
    const handler = handlers.get('library:analyzeMissingBpm');
    expect(handler).toBeDefined();
    const result = await handler?.({ sender: { send: jest.fn() } }, { jobId: 'batch' });
    expect(result).toMatchObject({ success: true });
    const reopened = await Library.open(
      new FileLibraryRepository(),
      join(directory, 'library.json'),
    );
    expect(reopened.snapshot().tracks[0]).toMatchObject({
      id: 'track',
      bpm: 120,
      timeSignature: '3/4',
      tempoCandidates: savedCandidates,
    });
  });
});
