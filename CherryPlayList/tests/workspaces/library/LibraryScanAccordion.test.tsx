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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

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

test('collapses and expands scan groups without changing the plan', async () => {
  const user = userEvent.setup();
  render(<LibraryWorkflowContent mode="scan" workspaceId="library" controls={controls} />);
  await screen.findByRole('region', { name: 'Группы изменений' });
  const newTracksSection = screen.getByRole('region', { name: 'Новые треки' });
  const toggle = within(newTracksSection).getByRole('button', { name: /Новые треки/ });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('new-song.mp3')).toBeVisible();
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('new-song.mp3')).not.toBeVisible();
  await user.click(toggle);
  expect(screen.getByText('new-song.mp3')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Применить' }));
  await waitFor(() => {
    const hasNewHashInAppliedPlan = (call: unknown) => {
      if (!isUnknownArray(call)) return false;
      const [channel, payload] = call;
      if (channel !== 'library:applyScan' || !isRecord(payload) || !isRecord(payload.plan)) {
        return false;
      }
      return (
        Array.isArray(payload.plan.tracks) &&
        payload.plan.tracks.some(
          (track: unknown) => isRecord(track) && track.contentHash === 'new-hash',
        )
      );
    };

    expect(jest.mocked(ipcService).invoke.mock.calls.some(hasNewHashInAppliedPlan)).toBe(true);
  });
});
