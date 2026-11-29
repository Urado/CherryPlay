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

const snapshot = {
  tracks: [
    {
      id: 'missing-bpm',
      fileRef: 'C:/Music/No BPM.mp3',
      sourceRef: 'C:/Music/No BPM.mp3',
      sourceRefs: ['C:/Music/No BPM.mp3'],
      tagIds: [],
      bpm: undefined,
      timeSignature: '4/4',
    },
  ],
  tags: [],
  groups: [],
};

const tempoCandidate = { bpm: 120, timeSignature: '4/4', tpm: 30 };
const scanTempoChange = {
  kind: 'tempo' as const,
  fileRefs: ['No BPM.mp3'],
  existingTrackId: 'missing-bpm',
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

const seed = (autoAnalyze: boolean) => {
  useLibraryStore.setState({
    snapshot,
    ready: true,
    selectedTrackId: 'missing-bpm',
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(autoAnalyze);
};

const configureImport = () => {
  jest.mocked(ipcService).showOpenFoldersDialog.mockResolvedValue(['C:/Music']);
  jest.mocked(ipcService).invoke.mockImplementation((channel, payload) => {
    if (channel === 'library:previewImport') {
      const analyzeBpm =
        typeof payload === 'object' && payload !== null && 'analyzeBpm' in payload
          ? payload.analyzeBpm === true
          : false;
      return Promise.resolve({
        plan: {
          tags: [],
          tracks: [
            {
              sourcePaths: ['C:/Music/No BPM.mp3'],
              tagNames: [],
              contentHash: 'hash',
              ...(analyzeBpm ? { tempoCandidates: [tempoCandidate] } : {}),
            },
          ],
        },
        fileCount: 1,
        scanErrors: [],
      });
    }
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: ['missing-bpm'],
        alreadyImported: [],
        failed: [],
        snapshot,
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
};

const configureScan = () => {
  jest.mocked(ipcService).invoke.mockImplementation((channel, payload) => {
    if (channel === 'library:previewScan') {
      const analyzeBpm =
        typeof payload === 'object' && payload !== null && 'analyzeBpm' in payload
          ? payload.analyzeBpm === true
          : false;
      return Promise.resolve({
        plan: { tags: [], tracks: analyzeBpm ? [scanTempoChange] : [] },
        fileCount: 1,
        scanErrors: [],
      });
    }
    if (channel === 'library:applyScan') return Promise.resolve({ snapshot });
    if (channel === 'library:cancelScan') return Promise.resolve({ cancelled: true });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  seed(false);
});

test('includes BPM candidates in import preview only when the shared preference is enabled', async () => {
  const user = userEvent.setup();
  configureImport();
  const view = render(<Harness />);

  const preference = screen.getByRole('checkbox', { name: 'Автоматически определять BPM' });
  expect(preference).not.toBeChecked();
  await user.click(preference);
  expect(useSettingsStore.getState().libraryAutoAnalyzeBpm).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));

  const removeProposal = await screen.findByRole('button', {
    name: 'Отключить BPM для трека «No BPM.mp3»',
  });
  expect(removeProposal).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));

  const previewCall = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:previewImport');
  expect(previewCall?.[1]).toMatchObject({ analyzeBpm: true });
  await waitFor(() => {
    const importCall = jest
      .mocked(ipcService)
      .invoke.mock.calls.find(([channel]) => channel === 'library:importFolder');
    expect(importCall?.[1]).toMatchObject({
      plan: { tracks: [{ contentHash: 'hash', tempoCandidates: [tempoCandidate] }] },
    });
  });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);

  view.unmount();
  jest.mocked(ipcService).invoke.mockClear();
  seed(false);
  configureImport();
  render(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText(/Найдено аудиофайлов/);
  expect(
    screen.queryByRole('button', { name: 'Отключить BPM для трека «No BPM.mp3»' }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));

  const disabledPreviewCall = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:previewImport');
  expect(disabledPreviewCall?.[1]).toMatchObject({ analyzeBpm: false });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});

test('includes BPM candidates in rescan preview only when the shared preference is enabled', async () => {
  const user = userEvent.setup();
  configureScan();
  seed(false);
  const view = render(<Harness />);

  await user.click(screen.getByRole('checkbox', { name: 'Автоматически определять BPM' }));
  expect(useSettingsStore.getState().libraryAutoAnalyzeBpm).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));

  const removeProposal = await screen.findByRole('button', {
    name: 'Отключить BPM для трека «No BPM.mp3»',
  });
  expect(removeProposal).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  const previewCall = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:previewScan');
  expect(previewCall?.[1]).toMatchObject({ analyzeBpm: true });
  await waitFor(() => {
    const applyCall = jest
      .mocked(ipcService)
      .invoke.mock.calls.find(([channel]) => channel === 'library:applyScan');
    expect(applyCall?.[1]).toMatchObject({
      plan: { tracks: [{ contentHash: 'hash', tempoCandidates: [tempoCandidate] }] },
    });
  });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);

  view.unmount();
  jest.mocked(ipcService).invoke.mockClear();
  configureScan();
  seed(false);
  render(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  await screen.findByText('Новых изменений нет.');
  await user.click(screen.getByRole('button', { name: 'Готово' }));

  const disabledPreviewCall = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:previewScan');
  expect(disabledPreviewCall?.[1]).toMatchObject({ analyzeBpm: false });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});

test('does not analyze tracks when a scan preview is cancelled', async () => {
  const user = userEvent.setup();
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan') return new Promise(() => undefined);
    if (channel === 'library:cancelScan') return Promise.resolve({ cancelled: true });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  seed(true);
  render(
    <LibraryWorkflowContent
      mode="scan"
      workspaceId="library"
      controls={{
        onClose: () => undefined,
        onOpenMode: () => true,
        onReturnToIdle: () => undefined,
        onModeLockChange: () => undefined,
      }}
    />,
  );

  await user.click(await screen.findByRole('button', { name: 'Отменить сканирование' }));
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm'),
  ).toBe(false);
});
