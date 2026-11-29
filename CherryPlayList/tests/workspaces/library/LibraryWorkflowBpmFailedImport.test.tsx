import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LibraryWorkflowWindowControls } from '../../../src/app/components/LibraryWorkflowWindowHost';
import { ipcService } from '../../../src/shared/services/ipcService';
import { useSettingsStore } from '../../../src/shared/stores';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showFolderDialog: jest.fn(),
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

const snapshot = {
  tracks: [
    {
      id: 'existing-track',
      fileRef: 'C:/Music/Existing.mp3',
      sourceRef: 'C:/Music/Existing.mp3',
      sourceRefs: ['C:/Music/Existing.mp3'],
      tagIds: [],
      bpm: undefined,
      timeSignature: '4/4',
    },
  ],
  tags: [],
  groups: [],
};

const controls: LibraryWorkflowWindowControls = {
  onClose: () => undefined,
  onOpenMode: () => true,
  onReturnToIdle: () => undefined,
  onModeLockChange: () => undefined,
};

beforeEach(() => {
  jest.clearAllMocks();
  useLibraryStore.setState({
    snapshot,
    ready: true,
    selectedTrackId: 'existing-track',
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(false);
});

test('does not auto-analyze when an applied import imported no sources and every source failed', async () => {
  const user = userEvent.setup();
  jest.mocked(ipcService).showOpenFoldersDialog.mockResolvedValue(['C:/NewMusic']);
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return Promise.resolve({
        plan: {
          tags: [],
          tracks: [{ sourcePaths: ['C:/NewMusic/Track.mp3'], tagNames: [] }],
        },
        fileCount: 1,
        scanErrors: [],
      });
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: [],
        alreadyImported: [],
        failed: [{ path: 'C:/NewMusic/Track.mp3', error: 'Файл недоступен' }],
        snapshot,
      });
    if (channel === 'library:getSnapshot') return Promise.resolve(snapshot);
    if (channel === 'library:analyzeMissingBpm')
      return Promise.resolve({ snapshot, analyzed: 1, errors: [], cancelled: false });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryWorkflowContent mode={null} workspaceId="library" controls={controls} />);

  await user.click(screen.getByRole('checkbox', { name: 'Автоматически определять BPM' }));
  expect(useSettingsStore.getState().libraryAutoAnalyzeBpm).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText(/Найдено аудиофайлов/);
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));

  expect(await screen.findByText('C:/NewMusic/Track.mp3: Файл недоступен')).toBeInTheDocument();
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});
