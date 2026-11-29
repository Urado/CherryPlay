import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';

import type {
  LibraryWorkflowMode,
  LibraryWorkflowWindowControls,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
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

const originalSnapshot = {
  tracks: [
    {
      id: 'track',
      fileRef: 'track.mp3',
      fileRefs: ['track.mp3'],
      sourceRef: 'track.mp3',
      sourceRefs: ['track.mp3'],
      contentHash: 'hash',
      tagIds: [],
    },
  ],
  tags: [],
  groups: [],
};
const analyzedSnapshot = {
  ...originalSnapshot,
  tracks: [{ ...originalSnapshot.tracks[0], bpm: 120, timeSignature: '4/4', tpm: 30 }],
};
const tempoCandidate = { bpm: 120, timeSignature: '4/4', tpm: 30 };
const unchangedTrackTempoChange = {
  kind: 'tempo' as const,
  fileRefs: ['track.mp3'],
  existingTrackId: 'track',
  contentHash: 'hash',
  tagNames: [],
  tempoCandidates: [tempoCandidate],
};

const Harness: React.FC = () => {
  const [mode, setMode] = useState<LibraryWorkflowMode | null>(null);
  const controls: LibraryWorkflowWindowControls = {
    onClose: () => undefined,
    onOpenMode: (nextMode) => {
      setMode(nextMode);
      return true;
    },
    onReturnToIdle: () => setMode(null),
    onModeLockChange: () => undefined,
  };
  return <LibraryWorkflowContent mode={mode} workspaceId="library" controls={controls} />;
};

const seedLibrary = () => {
  useLibraryStore.setState({
    snapshot: originalSnapshot,
    ready: true,
    selectedTrackId: 'track',
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
};

const previewCall = () =>
  jest.mocked(ipcService).invoke.mock.calls.find(([channel]) => channel === 'library:previewScan');
const applyCall = () =>
  jest.mocked(ipcService).invoke.mock.calls.find(([channel]) => channel === 'library:applyScan');

beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(true);
  seedLibrary();
});

test('offers BPM in the preview of a rescan without file changes and applies it with the scan plan', async () => {
  const user = userEvent.setup();
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan')
      return Promise.resolve({
        plan: { tags: [], tracks: [unchangedTrackTempoChange] },
        fileCount: 1,
        scanErrors: [{ path: 'broken.mp3', error: 'Ошибка чтения' }],
      });
    if (channel === 'library:applyScan') return Promise.resolve({ snapshot: analyzedSnapshot });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  expect(
    await screen.findByRole('button', { name: 'Отключить BPM для трека «track.mp3»' }),
  ).toBeVisible();
  expect(screen.getByText('broken.mp3: Ошибка чтения')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  await waitFor(() => {
    expect(applyCall()?.[1]).toMatchObject({
      plan: {
        tracks: [
          {
            kind: 'tempo',
            existingTrackId: 'track',
            contentHash: 'hash',
            tempoCandidates: [tempoCandidate],
          },
        ],
      },
    });
  });
  expect(useLibraryStore.getState().snapshot.tracks[0]).toMatchObject({
    bpm: 120,
    timeSignature: '4/4',
    tpm: 30,
  });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});

test('shows per-track BPM proposals for newly discovered tracks before applying the rescan', async () => {
  const user = userEvent.setup();
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan')
      return Promise.resolve({
        plan: {
          tags: [],
          tracks: [
            {
              kind: 'new-track',
              fileRefs: ['track.mp3'],
              contentHash: 'new-hash',
              tagNames: [],
              tempoCandidates: [tempoCandidate],
            },
          ],
        },
        fileCount: 1,
        scanErrors: [],
      });
    if (channel === 'library:applyScan') return Promise.resolve({ snapshot: analyzedSnapshot });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  expect(
    await screen.findByRole('button', { name: 'Отключить BPM для трека «track.mp3»' }),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  await waitFor(() => {
    expect(applyCall()?.[1]).toMatchObject({
      plan: { tracks: [{ contentHash: 'new-hash', tempoCandidates: [tempoCandidate] }] },
    });
  });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});

test('skips BPM analysis when the preference is disabled', async () => {
  const user = userEvent.setup();
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(false);
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan')
      return Promise.resolve({ plan: { tags: [], tracks: [] }, fileCount: 1, scanErrors: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  await screen.findByText('Новых изменений нет.');
  await user.click(screen.getByRole('button', { name: 'Готово' }));

  expect(previewCall()?.[1]).toMatchObject({ analyzeBpm: false });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});

test('closes an empty rescan without applying a plan or running a separate BPM analysis', async () => {
  const user = userEvent.setup();
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan')
      return Promise.resolve({ plan: { tags: [], tracks: [] }, fileCount: 1, scanErrors: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  await screen.findByText('Новых изменений нет.');
  await user.click(screen.getByRole('button', { name: 'Готово' }));

  expect(screen.getByRole('button', { name: 'Пересканировать библиотеку' })).toBeVisible();
  expect(applyCall()).toBeUndefined();
  expect(useLibraryStore.getState().snapshot).toEqual(originalSnapshot);
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});
