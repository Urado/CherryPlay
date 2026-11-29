import '@testing-library/jest-dom';
import { act, render, waitFor } from '@testing-library/react';
import React from 'react';

import type {
  LibraryWorkflowMode,
  LibraryWorkflowWindowControls,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import { ipcService } from '../../../src/shared/services/ipcService';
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

const emptySnapshot = { tracks: [], tags: [], groups: [] };

const Harness: React.FC = () => {
  const controls: LibraryWorkflowWindowControls = {
    onClose: jest.fn(),
    onOpenMode: jest.fn(() => true),
    onReturnToIdle: jest.fn(),
    onModeLockChange: jest.fn(),
  };
  const mode: LibraryWorkflowMode = 'scan';

  return <LibraryWorkflowContent mode={mode} workspaceId="library" controls={controls} />;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan')
      return Promise.resolve({ plan: { tags: [], tracks: [] }, fileCount: 0, scanErrors: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  useLibraryStore.setState({
    snapshot: emptySnapshot,
    ready: false,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
});

test('starts the automatic scan after the selected library becomes idle', async () => {
  render(<Harness />);

  act(() => {
    useLibraryStore.setState({ ready: true, busy: true });
  });
  expect(
    jest
      .mocked(ipcService)
      .invoke.mock.calls.some(([channel]) => channel === 'library:previewScan'),
  ).toBe(false);

  act(() => {
    useLibraryStore.setState({ busy: false });
  });

  await waitFor(() => {
    expect(
      jest
        .mocked(ipcService)
        .invoke.mock.calls.some(([channel]) => channel === 'library:previewScan'),
    ).toBe(true);
  });
});
