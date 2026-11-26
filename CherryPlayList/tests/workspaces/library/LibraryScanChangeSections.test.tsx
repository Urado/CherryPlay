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

const savedSnapshot = {
  tracks: [
    {
      id: 'saved-track',
      fileRef: 'C:/Library/song.mp3',
      fileRefs: ['C:/Library/song.mp3'],
      sourceRef: 'C:/Music/song.mp3',
      sourceRefs: [],
      contentHash: 'old-hash',
      tagIds: ['saved-tag-id'],
      bpm: 120,
    },
  ],
  tags: [{ id: 'saved-tag-id', name: 'SavedTag', type: 'Обычный' }],
  groups: [],
};

const scanPreview = {
  plan: {
    tags: [{ name: 'FreshTag', type: 'Обычный' }],
    tracks: [
      {
        kind: 'new-track' as const,
        fileRefs: ['Tango/new-song.mp3'],
        contentHash: 'new-hash',
        tagNames: ['FreshTag'],
      },
      {
        kind: 'attach-path' as const,
        fileRefs: ['Tango/added-path.mp3'],
        contentHash: 'saved-hash',
        existingTrackId: 'saved-track',
        tagNames: ['FreshTag'],
      },
      {
        kind: 'attach-path' as const,
        fileRefs: ['Tango/path-only.mp3'],
        contentHash: 'saved-hash',
        existingTrackId: 'saved-track',
        tagNames: [],
      },
      {
        kind: 'changed-path' as const,
        fileRefs: ['Tango/changed.mp3'],
        contentHash: 'changed-hash',
        previousContentHash: 'old-hash',
        existingTrackId: 'saved-track',
        resolution: 'new-track' as const,
        tagNames: ['SavedTag', 'FreshTag'],
      },
    ],
  },
  fileCount: 4,
  scanErrors: [],
  playablePathsByFileRef: {},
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
    snapshot: savedSnapshot,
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

  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan') return Promise.resolve(scanPreview);
    if (channel === 'library:applyScan') return Promise.resolve({ snapshot: savedSnapshot });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
});

test('groups scan changes by effective additions and preserves apply plan when rows move between sections', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);

  render(<LibraryWorkflowContent mode="scan" workspaceId="library" controls={controls} />);

  const newTracks = await screen.findByRole('region', { name: 'Новые треки' });
  const existingAdditions = screen.getByRole('region', {
    name: 'Новые теги для существующих треков',
  });
  const otherChanges = screen.getByRole('region', { name: 'Другие изменения' });

  expect(
    within(newTracks).getByRole('button', { name: 'Подробнее о треке «new-song.mp3»' }),
  ).toBeInTheDocument();
  expect(
    within(newTracks).getByRole('button', { name: 'Подробнее о треке «changed.mp3»' }),
  ).toBeInTheDocument();
  expect(
    within(existingAdditions).getByRole('button', { name: 'Подробнее о треке «added-path.mp3»' }),
  ).toBeInTheDocument();
  expect(
    within(otherChanges).getByRole('button', { name: 'Подробнее о треке «path-only.mp3»' }),
  ).toBeInTheDocument();
  expect(within(existingAdditions).queryByText('SavedTag')).not.toBeInTheDocument();

  await user.click(
    within(newTracks).getByRole('button', { name: 'Подробнее о треке «changed.mp3»' }),
  );
  const changedDetails = screen.getByRole('dialog', { name: 'Сведения о треке «changed.mp3»' });
  await user.click(within(changedDetails).getByRole('radio', { name: 'Тот же трек' }));

  const updatedExistingAdditions = await screen.findByRole('region', {
    name: 'Новые теги для существующих треков',
  });
  expect(
    within(updatedExistingAdditions).getByRole('button', {
      name: 'Подробнее о треке «changed.mp3»',
    }),
  ).toBeInTheDocument();
  expect(within(updatedExistingAdditions).queryByText('SavedTag')).not.toBeInTheDocument();

  await user.click(
    within(updatedExistingAdditions).getByRole('button', {
      name: 'Подробнее о треке «changed.mp3»',
    }),
  );
  const reopenedDetails = screen.getByRole('dialog', { name: 'Сведения о треке «changed.mp3»' });
  await user.click(
    within(reopenedDetails).getByRole('button', { name: 'Снять тег «FreshTag» с версии' }),
  );

  const updatedOtherChanges = await screen.findByRole('region', { name: 'Другие изменения' });
  expect(
    within(updatedOtherChanges).getByRole('button', {
      name: 'Подробнее о треке «changed.mp3»',
    }),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Применить' }));
  await waitFor(() => {
    const applyCall = mockedIpcService.invoke.mock.calls.find(
      ([channel]) => channel === 'library:applyScan',
    );
    const payload = applyCall?.[1] as {
      plan?: { tracks?: Array<{ fileRefs: string[]; tagNames: string[]; resolution?: string }> };
    };
    expect(payload.plan?.tracks?.map(({ tagNames }) => tagNames)).toEqual([
      ['FreshTag'],
      ['FreshTag'],
      [],
      [],
    ]);
    expect(payload.plan?.tracks?.[3]).toEqual(
      expect.objectContaining({
        fileRefs: ['Tango/changed.mp3'],
        resolution: 'same-track',
      }),
    );
  });
});
