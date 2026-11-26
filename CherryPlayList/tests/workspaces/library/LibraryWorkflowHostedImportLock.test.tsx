import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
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
const folderPreview = {
  plan: {
    tags: [{ name: 'Slow', type: 'Обычный' }],
    tracks: [
      {
        sourcePaths: ['C:/Music/Slow/song.mp3'],
        tagNames: ['Slow'],
        contentHash: 'slow-song',
      },
    ],
  },
  fileCount: 1,
  scanErrors: [],
};

const HostedImportWorkflow: React.FC = () => {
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
        <OpenImportButton />
      </div>
    </LibraryWorkflowWindowHost>
  );
};

const OpenImportButton: React.FC = () => {
  const { openLibraryWorkflow } = useLibraryWorkflowWindow();

  return (
    <button type="button" onClick={() => openLibraryWorkflow('import-folder', 'library')}>
      Open import
    </button>
  );
};

test('opens hosted folder import and previews a selected folder without an update loop', async () => {
  const user = userEvent.setup();
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.showFolderDialog.mockResolvedValue('C:/Music');
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport') return Promise.resolve(folderPreview);
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: ['slow-song'],
        alreadyImported: [],
        failed: [],
        snapshot: {},
      });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  mockedIpcService.on.mockReturnValue(jest.fn());
  useLibraryStore.setState({
    snapshot: emptySnapshot,
    ready: true,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });

  render(<HostedImportWorkflow />);
  await user.click(screen.getByRole('button', { name: 'Open import' }));
  expect(await screen.findByRole('button', { name: 'Выбрать папку…' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Выбрать папку…' }));
  await waitFor(() => {
    const previewStarted = mockedIpcService.invoke.mock.calls.some(
      ([channel, payload]) =>
        channel === 'library:previewFolderImport' &&
        typeof payload === 'object' &&
        payload !== null &&
        'path' in payload &&
        payload.path === 'C:/Music',
    );
    expect(previewStarted).toBe(true);
  });
  expect(await screen.findByText('Записей после объединения копий')).toBeInTheDocument();
});
