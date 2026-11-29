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

const candidates = [
  { bpm: 120.2, timeSignature: '4/4', tpm: 30 },
  { bpm: 120.1, timeSignature: '3/4', tpm: 40 },
];

beforeAll(() => {
  jest.spyOn(app, 'getPath').mockReturnValue(tmpdir());
  jest
    .spyOn(dialog, 'showOpenDialog')
    .mockImplementation(() => Promise.resolve({ canceled: false, filePaths: [directory] }));
  registerLibraryHandlers();
});

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'cherryplay-auto-meter-'));
  await Promise.all(
    ['missing.wav', 'known.wav', 'empty.wav'].map((file) =>
      writeFile(join(directory, file), 'audio'),
    ),
  );
  await writeFile(
    join(directory, 'library.json'),
    JSON.stringify({
      revision: 1,
      snapshot: {
        tracks: [
          { id: 'missing', fileRef: 'missing.wav', tagIds: [] },
          { id: 'known', fileRef: 'known.wav', tagIds: [], timeSignature: '3/4' },
          { id: 'empty', fileRef: 'empty.wav', tagIds: [] },
        ],
        tags: [],
        groups: [],
      },
    }),
  );
  jest
    .mocked(analyzeTempo)
    .mockImplementation((file) => Promise.resolve(file.endsWith('empty.wav') ? [] : candidates));
  await handlers.get('library:chooseCatalog')?.();
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

test('fills an unknown meter from the primary auto result while preserving an existing meter', async () => {
  const response = await handlers.get('library:analyzeMissingBpm')?.(
    { sender: { send: jest.fn() } },
    { jobId: 'auto-meter' },
  );
  expect(response).toMatchObject({ success: true });
  const library = await Library.open(new FileLibraryRepository(), join(directory, 'library.json'));
  expect(library.tracks().find((track) => track.id === 'missing')).toMatchObject({
    bpm: 120,
    timeSignature: '4/4',
    tpm: 30,
  });
  expect(library.tracks().find((track) => track.id === 'known')).toMatchObject({
    bpm: 120,
    timeSignature: '3/4',
    tpm: 40,
  });
  expect(library.tracks().find((track) => track.id === 'empty')?.timeSignature).toBeUndefined();
});

test('keeps a meter entered while analysis was running', async () => {
  let finish: ((result: typeof candidates) => void) | undefined;
  let started: (() => void) | undefined;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  jest.mocked(analyzeTempo).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
        started?.();
      }),
  );
  const batch = handlers.get('library:analyzeMissingBpm')?.(
    { sender: { send: jest.fn() } },
    { jobId: 'meter-race' },
  );
  await entered;
  await handlers.get('library:setTimeSignature')?.(
    {},
    { trackId: 'missing', timeSignature: '3/4' },
  );
  finish?.(candidates);
  expect(await batch).toMatchObject({ success: true });
  const library = await Library.open(new FileLibraryRepository(), join(directory, 'library.json'));
  expect(library.tracks().find((track) => track.id === 'missing')).toMatchObject({
    bpm: 120,
    timeSignature: '3/4',
    tpm: 40,
  });
});
