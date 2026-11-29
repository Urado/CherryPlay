import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LibraryWorkflowWindowControls } from '../../../src/app/components/LibraryWorkflowWindowHost';
import { ipcService } from '../../../src/shared/services/ipcService';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';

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

const existingSnapshot = {
  tracks: [
    {
      id: 'existing-track',
      fileRef: 'C:/Library/song.mp3',
      fileRefs: ['C:/Library/song.mp3'],
      sourceRef: 'C:/Music/song.mp3',
      sourceRefs: [],
      contentHash: 'old-hash',
      tagIds: ['existing-tag-id'],
      bpm: 120,
    },
  ],
  tags: [
    { id: 'existing-tag-id', name: 'ExistingTag', type: 'Обычный' },
    { id: 'folder-tag-id', name: 'FolderTag', type: 'Обычный' },
  ],
  groups: [],
};

const scanPreview = {
  plan: {
    tags: [
      { name: 'ExistingTag', type: 'Обычный' },
      { name: 'FolderTag', type: 'Обычный' },
    ],
    tracks: [
      {
        kind: 'changed-path' as const,
        fileRefs: ['Tango/FolderTag/song.mp3'],
        contentHash: 'new-hash',
        previousContentHash: 'old-hash',
        existingTrackId: 'existing-track',
        resolution: 'new-track' as const,
        tagNames: ['ExistingTag', 'FolderTag'],
      },
    ],
  },
  fileCount: 1,
  scanErrors: [],
  playablePathsByFileRef: {
    'Tango/FolderTag/song.mp3': 'C:/Music/Tango/FolderTag/song.mp3',
  },
};

const importPreview = {
  plan: {
    tags: [
      { name: 'ExistingTag', type: 'Обычный' },
      { name: 'FolderTag', type: 'Обычный' },
    ],
    tracks: [
      {
        sourcePaths: ['C:/Music/song.mp3'],
        tagNames: ['FolderTag'],
        contentHash: 'import-hash',
      },
    ],
  },
  fileCount: 1,
  scanErrors: [],
};

const controls: LibraryWorkflowWindowControls = {
  onClose: jest.fn(),
  onOpenMode: jest.fn(() => true),
  onReturnToIdle: jest.fn(),
  onModeLockChange: jest.fn(),
};

const resetLibraryStore = () => {
  useLibraryStore.setState({
    snapshot: existingSnapshot,
    ready: true,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: ['ExistingTag', 'FolderTag'],
    tagTypesByName: { ExistingTag: 'general', FolderTag: 'general' },
    groupTagsByGroupId: {},
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  resetLibraryStore();
});

test('separates changed-path additions from saved tags and keeps paths and resolution in track details', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan') return Promise.resolve(scanPreview);
    if (channel === 'library:applyScan') {
      return Promise.resolve({ snapshot: existingSnapshot });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryWorkflowContent mode="scan" workspaceId="library" controls={controls} />);

  const detailsButton = await screen.findByRole('button', {
    name: 'Подробнее о треке «song.mp3»',
  });
  await user.click(detailsButton);
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  const additions = within(details).getByRole('group', { name: 'Добавляемые теги' });
  const existing = within(details).getByRole('group', { name: 'Существующие теги' });

  expect(within(additions).getByText('ExistingTag')).toBeInTheDocument();
  expect(within(additions).getByText('FolderTag')).toBeInTheDocument();
  expect(within(existing).getByText('ExistingTag')).toBeInTheDocument();
  expect(within(existing).queryByRole('button')).not.toBeInTheDocument();
  expect(within(details).getByText('Tango/FolderTag/song.mp3')).toBeInTheDocument();
  expect(within(details).getByRole('radio', { name: 'Тот же трек' })).toBeInTheDocument();

  await user.click(within(details).getByRole('radio', { name: 'Тот же трек' }));
  const movedRowDetailsButton = await screen.findByRole('button', {
    name: 'Подробнее о треке «song.mp3»',
  });
  await user.click(movedRowDetailsButton);
  const movedDetails = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  const movedAdditions = within(movedDetails).getByRole('group', { name: 'Добавляемые теги' });
  expect(within(movedAdditions).queryByText('ExistingTag')).not.toBeInTheDocument();
  expect(within(movedAdditions).getByText('FolderTag')).toBeInTheDocument();

  await user.click(
    within(movedAdditions).getByRole('button', { name: 'Снять тег «FolderTag» с версии' }),
  );
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  await waitFor(() => {
    const applyCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:applyScan',
    );
    const appliedPlan = JSON.stringify(applyCall?.[1]);
    expect(appliedPlan).toContain('"resolution":"same-track","tagNames":[]');
  });
});

test('classifies an exact-match folder import as existing and keeps its paths and tags in details', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.showOpenFoldersDialog.mockResolvedValue(['C:/Music']);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport') return Promise.resolve(importPreview);
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: [],
        alreadyImported: ['existing-track'],
        failed: [],
        snapshot: existingSnapshot,
      });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryWorkflowContent mode="import-folder" workspaceId="library" controls={controls} />);
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByRole('button', { name: 'Подробнее о треке «song.mp3»' });
  const rowDetails = screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' });
  await user.click(rowDetails);

  const details = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  expect(within(details).getByText('Уже импортирован')).toBeInTheDocument();
  expect(within(details).getByText('C:/Music/song.mp3')).toBeInTheDocument();
  expect(within(details).getByRole('group', { name: 'Существующие теги' })).toHaveTextContent(
    'ExistingTag',
  );
  expect(
    within(details).queryByRole('group', { name: 'Добавляемые теги' }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await waitFor(() => {
    const importCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:importFolder',
    );
    expect(JSON.stringify(importCall?.[1])).toContain('"tagNames":[]');
  });
});
