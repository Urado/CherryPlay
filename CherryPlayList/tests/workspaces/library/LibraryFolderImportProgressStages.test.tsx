import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { useSettingsStore } from '../../../src/shared/stores/settingsStore';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showOpenFoldersDialog: jest.fn(),
  },
}));

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

const invoke = () => jest.spyOn(ipcService, 'invoke');
const on = () => jest.spyOn(ipcService, 'on');
const showFolderDialog = () => jest.spyOn(ipcService, 'showOpenFoldersDialog');

const preview = {
  fileCount: 1,
  scanErrors: [],
  plan: {
    tags: [{ name: 'Slow', type: 'Обычный' }],
    tracks: [
      {
        sourcePaths: ['C:/Music/Slow/song.mp3'],
        tagNames: ['Slow'],
        contentHash: 'song-hash',
      },
    ],
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.setState({ libraryAutoAnalyzeBpm: true });
  showFolderDialog().mockResolvedValue(['C:/Music']);
});

test('announces file search, BPM analysis and import as separate progress stages', async () => {
  const user = userEvent.setup();
  let publishProgress: ((value: unknown) => void) | undefined;
  on().mockImplementation((channel, listener) => {
    if (channel === 'library:folderImportProgress') publishProgress = listener;
    return jest.fn();
  });

  let finishPreview!: (value: typeof preview) => void;
  let finishImport!: (value: unknown) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return new Promise((resolve) => {
        finishPreview = resolve;
      });
    if (channel === 'library:importFolder')
      return new Promise((resolve) => {
        finishImport = resolve;
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn().mockResolvedValue(undefined)}
      existingTagTypes={{}}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText('Подсчёт файлов…');

  const previewCall = invoke().mock.calls.find(([channel]) => channel === 'library:previewImport');
  const previewPayload = previewCall?.[1];
  if (
    typeof previewPayload !== 'object' ||
    previewPayload === null ||
    !('jobId' in previewPayload) ||
    typeof previewPayload.jobId !== 'string'
  )
    throw new Error('Expected the folder preview job identifier');

  act(() => {
    publishProgress?.({
      jobId: previewPayload.jobId,
      stage: 'files',
      processed: 2,
      total: 6,
      currentPath: 'Slow/song.mp3',
    });
  });
  expect(await screen.findByRole('progressbar', { name: 'Поиск аудиофайлов' })).toHaveValue(2);
  expect(screen.getByText('Поиск аудиофайлов: 2 из 6')).toBeInTheDocument();

  act(() => {
    publishProgress?.({
      jobId: previewPayload.jobId,
      stage: 'bpm',
      processed: 1,
      total: 3,
      currentPath: 'Slow/song.mp3',
    });
  });
  expect(await screen.findByRole('progressbar', { name: 'Анализ BPM' })).toHaveValue(1);
  expect(screen.getByText('Анализ BPM: 1 из 3')).toBeInTheDocument();

  await act(async () => {
    finishPreview(preview);
    await Promise.resolve();
  });
  await user.click(await screen.findByRole('button', { name: 'Импортировать', exact: true }));

  expect(await screen.findByRole('progressbar', { name: 'Импорт файлов' })).toHaveValue(0);
  expect(screen.getByText('Добавление файлов…')).toBeInTheDocument();

  await act(async () => {
    finishImport({ imported: ['song-hash'], alreadyImported: [], failed: [], snapshot: {} });
    await Promise.resolve();
  });
});
