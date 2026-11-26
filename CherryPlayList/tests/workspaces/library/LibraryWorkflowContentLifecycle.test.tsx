import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef } from 'react';

import {
  LibraryWorkflowWindowHost,
  useLibraryWorkflowWindow,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import { ipcService } from '../../../src/shared/services/ipcService';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showFolderDialog: jest.fn(),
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

const emptySnapshot = { tracks: [], tags: [], groups: [] };

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
});

const WorkflowApplication: React.FC = () => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, controls) =>
        mode && workspaceId ? (
          <LibraryWorkflowContent mode={mode} workspaceId={workspaceId} controls={controls} />
        ) : null
      }
    >
      <div ref={contentContainerRef}>
        <OpenWorkflowButton />
      </div>
    </LibraryWorkflowWindowHost>
  );
};

const OpenWorkflowButton: React.FC = () => {
  const { openLibraryWorkflow } = useLibraryWorkflowWindow();

  return (
    <button type="button" onClick={() => openLibraryWorkflow('scan', 'library')}>
      Open scan
    </button>
  );
};

test('keeps the active scan progress when the floating window is hidden and reopened', async () => {
  let publishProgress: ((value: unknown) => void) | undefined;
  let resolvePreview!: (value: unknown) => void;
  const mockedIpcService = jest.mocked(ipcService);
  let activeJobId: string | undefined;

  mockedIpcService.invoke.mockImplementation((channel, payload) => {
    if (channel === 'library:previewScan') {
      if (typeof payload === 'object' && payload !== null && 'jobId' in payload) {
        const jobId = payload.jobId;
        if (typeof jobId === 'string') activeJobId = jobId;
      }
      return new Promise((resolve) => {
        resolvePreview = resolve;
      });
    }
    if (channel === 'library:cancelScan') return Promise.resolve({ cancelled: true });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  mockedIpcService.on.mockImplementation((channel, listener) => {
    if (channel === 'library:scanProgress') publishProgress = listener;
    return jest.fn();
  });
  useLibraryStore.setState({
    snapshot: emptySnapshot,
    ready: true,
    selectedTrackId: null,
    busy: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });

  const user = userEvent.setup();
  render(<WorkflowApplication />);
  await user.click(screen.getByRole('button', { name: 'Open scan' }));

  await waitFor(() => {
    expect(activeJobId).toEqual(expect.any(String));
  });
  const previewCallsBeforeHide = mockedIpcService.invoke.mock.calls.filter(
    ([channel]) => channel === 'library:previewScan',
  ).length;
  if (!activeJobId) throw new Error('Expected an active scan job');

  act(() => {
    publishProgress?.({
      jobId: activeJobId,
      processed: 1,
      total: 3,
      currentPath: 'Tango/Slow/song.wav',
    });
  });

  expect(await screen.findByRole('progressbar', { name: 'Прогресс сканирования' })).toHaveValue(1);
  expect(screen.getByText('Tango/Slow/song.wav')).toBeInTheDocument();

  await user.click(
    screen.getByRole('button', {
      name: 'Скрыть окно импорта и сканирования медиатеки',
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Open scan' }));

  expect(
    mockedIpcService.invoke.mock.calls.filter(([channel]) => channel === 'library:previewScan'),
  ).toHaveLength(previewCallsBeforeHide);
  expect(await screen.findByRole('progressbar', { name: 'Прогресс сканирования' })).toHaveValue(1);
  expect(screen.getByText('Tango/Slow/song.wav')).toBeInTheDocument();

  await act(async () => {
    resolvePreview({ plan: { tags: [], tracks: [] }, fileCount: 0, scanErrors: [] });
    await Promise.resolve();
  });
});
