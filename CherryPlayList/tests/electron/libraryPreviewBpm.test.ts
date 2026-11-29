/** @jest-environment node */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { dialog, ipcMain } from 'electron';

import { analyzeTempo } from '../../electron/audio/tempoAnalyzer';
import { registerLibraryHandlers } from '../../electron/ipc/library';

jest.mock('../../electron/audio/tempoAnalyzer', () => ({ analyzeTempo: jest.fn() }));
jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => tmpdir()) },
  BrowserWindow: { getFocusedWindow: () => undefined, getAllWindows: () => [] },
  dialog: { showOpenDialog: jest.fn() },
  ipcMain: { handle: jest.fn() },
}));

type Track = {
  kind?: string;
  fileRefs?: string[];
  sourcePaths?: string[];
  contentHash: string;
  tagNames: string[];
  tempoCandidates?: Array<{ bpm: number; timeSignature: string; tpm?: number }>;
};
type Result = {
  success: boolean;
  error?: string;
  data: {
    plan: { tracks: Track[]; tags: unknown[] };
    snapshot: { tracks: Array<{ bpm?: number; fileRef: string }> };
    tracks: Array<{ bpm?: number; fileRef: string }>;
  };
};
const event = { sender: { send: jest.fn() } };
const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
let directory: string;
let source: string;

beforeAll(() => {
  registerLibraryHandlers();
  for (const [channel, handler] of jest.mocked(ipcMain).handle.mock.calls)
    handlers.set(channel, handler as (...args: unknown[]) => Promise<unknown>);
});
beforeEach(async () => {
  jest.clearAllMocks();
  directory = await mkdtemp(join(tmpdir(), 'library-preview-bpm-'));
  source = await mkdtemp(join(tmpdir(), 'library-preview-source-'));
  jest
    .mocked(dialog)
    .showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [directory], bookmarks: [] });
  jest.mocked(analyzeTempo).mockResolvedValue([{ bpm: 123.4, timeSignature: '4/4', tpm: 30.8 }]);
  await handlers.get('library:chooseCatalog')?.();
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
  await rm(source, { recursive: true, force: true });
});

test('scan proposes BPM before applying and can leave one track without BPM', async () => {
  await writeFile(join(directory, 'one.wav'), 'one');
  await writeFile(join(directory, 'two.wav'), 'two');
  const preview = (await handlers.get('library:previewScan')?.(event, {
    jobId: 'scan',
    analyzeBpm: true,
  })) as Result;
  expect(preview.success).toBe(true);
  expect(preview.data.plan.tracks).toHaveLength(2);
  expect(preview.data.plan.tracks[0].tempoCandidates?.[0]).toEqual({
    bpm: 123,
    timeSignature: '4/4',
    tpm: 31,
  });
  const before = (await handlers.get('library:getSnapshot')?.()) as Result;
  expect(before.data.tracks).toHaveLength(0);
  delete preview.data.plan.tracks[0].tempoCandidates;
  const applied = (await handlers.get('library:applyScan')?.(event, {
    jobId: 'scan',
    plan: preview.data.plan,
  })) as Result;
  expect(applied.success).toBe(true);
  expect(applied.data.snapshot.tracks.filter((track) => track.bpm === 123)).toHaveLength(1);
  expect(applied.data.snapshot.tracks.filter((track) => track.bpm === undefined)).toHaveLength(1);

  const next = (await handlers.get('library:previewScan')?.(event, {
    jobId: 'rescan',
    analyzeBpm: true,
  })) as Result;
  expect(next.success).toBe(true);
  expect(next.data.plan.tracks).toHaveLength(1);
  expect(next.data.plan.tracks[0].kind).toBe('tempo');
});

test('import proposes tempo without mutating the library and applies accepted tempo', async () => {
  const path = join(source, 'song.wav');
  await writeFile(path, 'audio');
  const preview = (await handlers.get('library:previewImport')?.(event, {
    jobId: 'preview',
    analyzeBpm: true,
    sources: [{ kind: 'file', path }],
    sharedTagNames: [],
  })) as Result;
  expect(preview.success).toBe(true);
  expect(preview.data.plan.tracks[0].tempoCandidates?.[0].bpm).toBe(123);
  const result = (await handlers.get('library:importFolder')?.(event, {
    jobId: 'import',
    plan: preview.data.plan,
  })) as Result;
  expect(result.success).toBe(true);
  expect(result.data.snapshot.tracks[0].bpm).toBe(123);
});
