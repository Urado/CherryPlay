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
    showOpenFilesDialog: jest.fn(),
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
      id: 'content-track',
      fileRef: 'C:/Library/content.wav',
      fileRefs: ['C:/Library/content.wav'],
      sourceRef: 'C:/Existing/content.wav',
      sourceRefs: [],
      contentHash: 'content-hash',
      tagIds: ['saved-tag-id'],
      bpm: 120,
      timeSignature: '4/4',
    },
    {
      id: 'source-track',
      fileRef: 'C:/Library/exact.wav',
      fileRefs: ['C:/Library/exact.wav'],
      sourceRef: 'C:/Import/exact.wav',
      sourceRefs: [],
      contentHash: 'source-hash',
      tagIds: ['exact-tag-id'],
      bpm: 100,
      timeSignature: '3/4',
    },
  ],
  tags: [
    { id: 'saved-tag-id', name: 'SavedTag', type: 'Обычный' },
    { id: 'exact-tag-id', name: 'ExactTag', type: 'Обычный' },
    { id: 'fresh-tag-id', name: 'FreshTag', type: 'Обычный' },
  ],
  groups: [],
};

const importPreview = {
  plan: {
    tags: [
      { name: 'SavedTag', type: 'Обычный' },
      { name: 'FreshTag', type: 'Обычный' },
    ],
    tracks: [
      {
        sourcePaths: ['C:/Import/new.wav'],
        tagNames: ['FreshTag'],
        contentHash: 'new-hash',
      },
      {
        sourcePaths: ['C:/Import/content-match.wav'],
        tagNames: ['SavedTag', 'FreshTag'],
        contentHash: 'content-hash',
      },
      {
        sourcePaths: ['C:/Import/exact.wav'],
        tagNames: ['FreshTag'],
        contentHash: 'source-hash',
      },
    ],
  },
  matchesByContentHash: {
    'content-hash': { kind: 'content' as const, trackId: 'content-track' },
    'source-hash': { kind: 'source' as const, trackId: 'source-track' },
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

beforeEach(() => {
  jest.clearAllMocks();
  useLibraryStore.setState({
    snapshot: existingSnapshot,
    ready: true,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: ['SavedTag', 'ExactTag', 'FreshTag'],
    tagTypesByName: { SavedTag: 'general', ExactTag: 'general', FreshTag: 'general' },
    groupTagsByGroupId: {},
  });

  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.showOpenFilesDialog.mockResolvedValue([
    'C:/Import/new.wav',
    'C:/Import/content-match.wav',
    'C:/Import/exact.wav',
  ]);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport') return Promise.resolve(importPreview);
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: ['new-hash'],
        alreadyImported: ['source-track', 'content-track'],
        failed: [],
        snapshot: existingSnapshot,
      });
    }
    if (channel === 'library:getSnapshot') return Promise.resolve(existingSnapshot);
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
});

test('separates new, content-matched and exact-source imports while applying only eligible additions', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);

  render(<LibraryWorkflowContent mode="import-folder" workspaceId="library" controls={controls} />);
  await user.click(screen.getByRole('button', { name: 'Добавить файлы…' }));

  const newTracks = await screen.findByRole('region', { name: 'Новые треки' });
  const tagUpdates = screen.getByRole('region', {
    name: 'Новые теги для существующих треков',
  });
  const alreadyInLibrary = screen.getByRole('region', { name: 'Уже в библиотеке' });

  expect(
    within(newTracks).getByRole('button', { name: 'Подробнее о треке «new.wav»' }),
  ).toBeInTheDocument();
  expect(
    within(tagUpdates).getByRole('button', {
      name: 'Подробнее о треке «content-match.wav»',
    }),
  ).toBeInTheDocument();
  expect(
    within(alreadyInLibrary).getByRole('button', {
      name: 'Подробнее о треке «exact.wav»',
    }),
  ).toBeInTheDocument();

  await user.click(
    within(tagUpdates).getByRole('button', {
      name: 'Подробнее о треке «content-match.wav»',
    }),
  );
  const contentDetails = screen.getByRole('dialog', {
    name: 'Сведения о треке «content-match.wav»',
  });
  expect(
    within(contentDetails).getByRole('group', { name: 'Существующие теги' }),
  ).toHaveTextContent('SavedTag');
  expect(within(contentDetails).getByRole('group', { name: 'Добавляемые теги' })).toHaveTextContent(
    'FreshTag',
  );
  expect(contentDetails).toHaveTextContent('120 BPM · 4/4');

  await user.click(
    within(alreadyInLibrary).getByRole('button', {
      name: 'Подробнее о треке «exact.wav»',
    }),
  );
  const exactDetails = screen.getByRole('dialog', { name: 'Сведения о треке «exact.wav»' });
  expect(exactDetails).toHaveTextContent('Уже импортирован');
  expect(exactDetails).toHaveTextContent('100 BPM · 3/4');
  expect(
    within(exactDetails).queryByRole('group', { name: 'Добавляемые теги' }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await waitFor(() => {
    const applyCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:importFolder',
    );
    const payload = applyCall?.[1] as {
      plan?: { tracks?: Array<{ contentHash: string; tagNames: string[] }> };
    };
    const tracks = payload.plan?.tracks ?? [];
    expect(tracks.find(({ contentHash }) => contentHash === 'new-hash')?.tagNames).toContain(
      'FreshTag',
    );
    expect(tracks.find(({ contentHash }) => contentHash === 'content-hash')?.tagNames).toContain(
      'FreshTag',
    );
    expect(tracks.find(({ contentHash }) => contentHash === 'source-hash')?.tagNames).toEqual([]);
  });
});
