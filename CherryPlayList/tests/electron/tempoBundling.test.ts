/** @jest-environment node */

import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { app } from 'electron';

import { analyzeTempo } from '../../electron/audio/tempoAnalyzer';

jest.mock('electron', () => ({
  app: { isPackaged: false, getAppPath: jest.fn(() => 'C:\\project') },
}));

jest.mock('../../electron/audio/loudnessScanner', () => ({
  resolveFfmpegPath: () => 'C:\\ffmpeg\\ffmpeg.exe',
}));

jest.mock('node:child_process', () => {
  const util = jest.requireActual<typeof import('node:util')>('node:util');
  const run = jest.fn().mockResolvedValue({
    stdout: JSON.stringify({ status: 'ok', primary: [{ bpm: 120, meter: '4/4' }], reserves: [] }),
  });
  return { execFile: Object.assign(jest.fn(), { [util.promisify.custom]: run }) };
});

describe('bundled tempo analyzer', () => {
  const originalPath = process.env.CHERRYPLAY_MUSICMODELL_PATH;
  const originalResourcesPath = process.resourcesPath;
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');

  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    delete process.env.CHERRYPLAY_MUSICMODELL_PATH;
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (platformDescriptor) Object.defineProperty(process, 'platform', platformDescriptor);
  });

  afterAll(() => {
    if (originalPath === undefined) delete process.env.CHERRYPLAY_MUSICMODELL_PATH;
    else process.env.CHERRYPLAY_MUSICMODELL_PATH = originalPath;
    process.resourcesPath = originalResourcesPath;
  });

  test('uses the project binary during development without configuration', async () => {
    Object.assign(app, { isPackaged: false });
    await expect(analyzeTempo('track.wav')).resolves.toEqual([{ bpm: 120, timeSignature: '4/4' }]);
    expect(promisify(execFile)).toHaveBeenCalledWith(
      join(app.getAppPath(), 'resources', 'musicmodell', 'musicmodell.exe'),
      ['track.wav', '--top', '5'],
      expect.objectContaining({ windowsHide: true }),
    );
  });

  test('uses the resources binary in a packaged application', async () => {
    Object.assign(app, { isPackaged: true });
    process.resourcesPath = 'C:\\packaged\\resources';
    await expect(analyzeTempo('track.wav')).resolves.toEqual([{ bpm: 120, timeSignature: '4/4' }]);
    expect(promisify(execFile)).toHaveBeenCalledWith(
      join(process.resourcesPath, 'musicmodell', 'musicmodell.exe'),
      ['track.wav', '--top', '5'],
      expect.objectContaining({ windowsHide: true }),
    );
  });
});
