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
      id: 'saved-track',
      fileRef: 'C:/Library/kept.mp3',
      fileRefs: ['C:/Library/kept.mp3'],
      sourceRef: 'C:/Music/kept.mp3',
      sourceRefs: [],
      contentHash: 'saved-hash',
      tagIds: ['saved-tag-id'],
      bpm: 120,
    },
  ],
  tags: [{ id: 'saved-tag-id', name: 'SavedTag', type: 'Обычный' }],
  groups: [],
};

const scanPreview = {
  plan: {
    tags: [
      { name: 'TangoTag', type: 'Танец' },
      { name: 'FolderTag', type: 'Обычный' },
    ],
    tracks: [
      {
        kind: 'new-track' as const,
        fileRefs: ['Tango/song-a.mp3'],
        contentHash: 'scan-a',
        tagNames: ['TangoTag'],
      },
      {
        kind: 'new-track' as const,
        fileRefs: ['Folder/song-b.mp3'],
        contentHash: 'scan-b',
        tagNames: ['FolderTag'],
      },
    ],
  },
  fileCount: 2,
  scanErrors: [],
  playablePathsByFileRef: {
    'Tango/song-a.mp3': 'C:/Music/Tango/song-a.mp3',
    'Folder/song-b.mp3': 'C:/Music/Folder/song-b.mp3',
  },
};

const importPreview = {
  plan: {
    tags: [
      { name: 'TangoTag', type: 'Танец' },
      { name: 'FolderTag', type: 'Обычный' },
    ],
    tracks: [
      {
        sourcePaths: ['C:/Music/Tango/song-a.mp3'],
        tagNames: ['TangoTag'],
        contentHash: 'import-a',
      },
      {
        sourcePaths: ['C:/Music/Folder/song-b.mp3'],
        tagNames: ['FolderTag'],
        contentHash: 'import-b',
      },
      {
        sourcePaths: ['C:/Music/kept.mp3'],
        tagNames: ['FolderTag'],
        contentHash: 'saved-hash',
      },
    ],
  },
  fileCount: 3,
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
    availableTags: ['SavedTag'],
    tagTypesByName: { SavedTag: 'general' },
    groupTagsByGroupId: {},
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  resetLibraryStore();
});

test('scan tag controls keep all proposals visible, re-enable only selected sources, and apply manual common tags', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan') return Promise.resolve(scanPreview);
    if (channel === 'library:applyScan') return Promise.resolve({ snapshot: existingSnapshot });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryWorkflowContent mode="scan" workspaceId="library" controls={controls} />);

  const proposals = await screen.findByRole('group', { name: 'Предложенные теги' });
  expect(within(proposals).getByRole('checkbox', { name: 'TangoTag' })).toBeChecked();
  expect(within(proposals).getByRole('checkbox', { name: 'FolderTag' })).toBeChecked();

  await user.click(within(proposals).getByRole('button', { name: 'Отключить все предложения' }));
  expect(within(proposals).getByRole('checkbox', { name: 'TangoTag' })).not.toBeChecked();
  expect(within(proposals).getByRole('checkbox', { name: 'FolderTag' })).not.toBeChecked();

  await user.click(within(proposals).getByRole('checkbox', { name: 'TangoTag' }));
  expect(within(proposals).getByRole('checkbox', { name: 'TangoTag' })).toBeChecked();
  expect(within(proposals).getByRole('checkbox', { name: 'FolderTag' })).not.toBeChecked();

  const otherTags = within(within(proposals).getByRole('group', { name: 'Остальные теги' }));
  await user.click(otherTags.getByRole('button', { name: 'Добавить тег' }));
  await user.type(otherTags.getByRole('combobox'), 'Saved');
  await user.click(screen.getByRole('option', { name: 'SavedTag' }));
  expect(otherTags.getByRole('checkbox', { name: 'SavedTag' })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Применить' }));
  await waitFor(() => {
    const applyCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:applyScan',
    );
    const payload = applyCall?.[1] as {
      plan?: { tags?: Array<{ name: string }>; tracks?: Array<{ tagNames: string[] }> };
    };
    expect(payload.plan?.tags?.map(({ name }) => name)).toEqual(['TangoTag', 'SavedTag']);
    expect(payload.plan?.tracks?.map(({ tagNames }) => tagNames)).toEqual([
      ['TangoTag', 'SavedTag'],
      ['SavedTag'],
    ]);
  });
});

test('folder import bulk-off preserves manual tags and excludes exact existing records', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.showOpenFoldersDialog.mockResolvedValue(['C:/Music']);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport') return Promise.resolve(importPreview);
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: [],
        alreadyImported: ['saved-track'],
        failed: [],
        snapshot: existingSnapshot,
      });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryWorkflowContent mode="import-folder" workspaceId="library" controls={controls} />);
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByRole('button', { name: 'Подробнее о треке «song-a.mp3»' });

  const dances = within(screen.getByRole('group', { name: 'Танцы' }));
  const otherTags = within(screen.getByRole('group', { name: 'Остальные теги' }));
  expect(dances.getByRole('checkbox', { name: 'TangoTag' })).toBeChecked();
  expect(otherTags.getByRole('checkbox', { name: 'FolderTag' })).toBeChecked();

  await user.click(otherTags.getByRole('button', { name: 'Добавить тег' }));
  await user.type(otherTags.getByRole('combobox'), 'ManualTag');
  await user.click(otherTags.getByRole('button', { name: 'Добавить «ManualTag»' }));
  await user.click(screen.getByRole('button', { name: 'Отключить все теги из папок' }));
  expect(dances.getByRole('checkbox', { name: 'TangoTag' })).not.toBeChecked();
  expect(otherTags.getByRole('checkbox', { name: 'FolderTag' })).not.toBeChecked();
  expect(otherTags.getByRole('checkbox', { name: 'ManualTag' })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await waitFor(() => {
    const importCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:importFolder',
    );
    const payload = importCall?.[1] as {
      plan?: { tags?: Array<{ name: string }>; tracks?: Array<{ tagNames: string[] }> };
    };
    expect(payload.plan?.tags?.map(({ name }) => name)).toEqual(['ManualTag']);
    expect(payload.plan?.tracks?.map(({ tagNames }) => tagNames)).toEqual([
      ['ManualTag'],
      ['ManualTag'],
      [],
    ]);
  });
});
