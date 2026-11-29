import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef, useState } from 'react';

import {
  LibraryWorkflowWindowHost,
  useLibraryWorkflowWindow,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import { LIBRARY_TRACK_GROUP_WORKSPACE_ID } from '../../../src/core/constants/workspace';
import type { Layout } from '../../../src/core/types/layout';
import { ipcService } from '../../../src/shared/services/ipcService';
import { useLayoutStore } from '../../../src/shared/stores/layoutStore';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';
import { LibraryWorkflowWorkspaceView } from '../../../src/workspaces/libraryWorkflow/LibraryWorkflowWorkspaceView';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showFolderDialog: jest.fn(),
    showOpenFoldersDialog: jest.fn(),
    showOpenFileDialog: jest.fn(),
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

const floatingLayout: Layout = {
  version: 1,
  rootZone: {
    id: 'library-zone',
    type: 'workspace',
    workspaceId: 'library',
    workspaceType: 'library',
    size: 100,
  },
};

const dockedLayout: Layout = {
  version: 1,
  rootZone: {
    id: 'workflow-zone',
    type: 'workspace',
    workspaceId: 'library-workflow',
    workspaceType: 'library-workflow',
    size: 100,
  },
};

const snapshot = {
  tracks: [
    {
      id: 'track',
      fileRef: 'Tango/song.mp3',
      fileRefs: ['Tango/song.mp3'],
      sourceRef: 'Tango/song.mp3',
      sourceRefs: ['Tango/song.mp3'],
      contentHash: 'existing-song',
      tagIds: [],
      bpm: 120,
    },
  ],
  tags: [],
  groups: [],
};

const scanPreview = {
  plan: {
    tags: [],
    tracks: [
      {
        kind: 'new-track',
        fileRefs: ['Tango/new-song.mp3'],
        contentHash: 'new-song',
        tagNames: [],
      },
    ],
  },
  fileCount: 2,
  scanErrors: [],
};

const WorkspaceContent: React.FC = () => {
  const [sameOwnerResult, setSameOwnerResult] = useState<boolean | null>(null);
  const workflowWindow = useLibraryWorkflowWindow();

  return (
    <>
      <LibraryView workspaceId="library" zoneId="catalog" />
      <LibraryTrackGroupView workspaceId={LIBRARY_TRACK_GROUP_WORKSPACE_ID} zoneId="details" />
      <button
        type="button"
        onClick={() => setSameOwnerResult(workflowWindow.openLibraryWorkflow('scan', 'library'))}
      >
        Reopen scan from catalog
      </button>
      {useLayoutStore.getState().layout.rootZone.workspaceType === 'library-workflow' && (
        <LibraryWorkflowWorkspaceView />
      )}
      {sameOwnerResult !== null && (
        <output data-testid="same-owner-result">{String(sameOwnerResult)}</output>
      )}
    </>
  );
};

const Harness: React.FC = () => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, controls) => (
        <LibraryWorkflowContent mode={mode} workspaceId={workspaceId} controls={controls} />
      )}
    >
      <div ref={contentContainerRef} data-testid="layout-container">
        <WorkspaceContent />
      </div>
    </LibraryWorkflowWindowHost>
  );
};
let previousLayout: Layout;
let previousLayoutEditMode: boolean;

const seedLibrary = () => {
  useLibraryStore.setState({
    snapshot,
    ready: true,
    selectedTrackId: 'track',
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [
      {
        id: 'track',
        title: 'song.mp3',
        artist: '',
        audioFileFormats: ['MP3'],
        audioFilePath: 'D:/Audio/Tango/song.mp3',
        tags: [],
        bpm: 120,
      },
    ],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    refresh: () => Promise.resolve(),
  });
};

const startScanFromCatalog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Открыть импорт' }));
  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  await screen.findByRole('region', { name: 'Проверка изменений' });
};

beforeEach(() => {
  jest.clearAllMocks();
  const layoutState = useLayoutStore.getState();
  previousLayout = layoutState.layout;
  previousLayoutEditMode = layoutState.isLayoutEditMode;
  useLayoutStore.setState({ layout: floatingLayout, isLayoutEditMode: false });
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewScan') return Promise.resolve(scanPreview);
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  jest.mocked(ipcService).on.mockReturnValue(jest.fn());
  seedLibrary();
});

afterEach(() => {
  jest.restoreAllMocks();
  useLayoutStore.setState({
    layout: previousLayout,
    isLayoutEditMode: previousLayoutEditMode,
  });
});

test('lets the track card reopen a hidden scan owned by the catalog without changing its owner or mode', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await startScanFromCatalog(user);

  await user.click(
    screen.getByRole('button', { name: 'Скрыть окно импорта и сканирования медиатеки' }),
  );
  await user.click(
    within(screen.getByRole('region', { name: 'Параметры трека' })).getByRole('button', {
      name: 'Перейти к операции',
    }),
  );

  const workflow = screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' });
  expect(workflow).toHaveFocus();
  expect(screen.getByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
  expect(screen.getByText('new-song.mp3')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Reopen scan from catalog' }));
  await waitFor(() => expect(screen.getByTestId('same-owner-result')).toHaveTextContent('true'));
  expect(screen.getByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
});

test('keeps the locked operation available from the track card when the workflow is docked', async () => {
  useLayoutStore.setState({ layout: dockedLayout });
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Пересканировать библиотеку' }));
  await screen.findByRole('region', { name: 'Проверка изменений' });

  await user.click(
    within(screen.getByRole('region', { name: 'Параметры трека' })).getByRole('button', {
      name: 'Перейти к операции',
    }),
  );

  expect(screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' })).toHaveFocus();
  expect(screen.getByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
  expect(screen.getByText('new-song.mp3')).toBeInTheDocument();
});
