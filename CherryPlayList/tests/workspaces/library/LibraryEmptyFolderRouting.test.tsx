import '@testing-library/jest-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef } from 'react';

import { LibraryWorkflowWindowHost } from '../../../src/app/components/LibraryWorkflowWindowHost';
import type { Layout } from '../../../src/core/types/layout';
import { ipcService } from '../../../src/shared/services/ipcService';
import { useLayoutStore } from '../../../src/shared/stores/layoutStore';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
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

const emptySnapshot = { tracks: [], tags: [], groups: [] };
const scanPreview = {
  plan: {
    tags: [],
    tracks: [
      {
        kind: 'new-track',
        fileRefs: ['Tango/song.mp3'],
        contentHash: 'song-content',
        tagNames: [],
      },
    ],
  },
  fileCount: 1,
  scanErrors: [],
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
        <LibraryView workspaceId="library" zoneId="library-zone" />
        <button type="button" onClick={() => useLayoutStore.setState({ layout: dockedLayout })}>
          Dock workflow
        </button>
        <button type="button" onClick={() => useLayoutStore.setState({ layout: floatingLayout })}>
          Undock workflow
        </button>
        {useLayoutStore.getState().layout.rootZone.workspaceType === 'library-workflow' && (
          <LibraryWorkflowWorkspaceView />
        )}
      </div>
    </LibraryWorkflowWindowHost>
  );
};

let previousLayout: Layout;
let previousLayoutEditMode: boolean;

const chooseEmptyLibrary = async () => {
  await act(async () => {
    await useLibraryStore.getState().chooseCatalog();
  });
};

const setupLibrary = () => {
  const mockedIpcService = jest.mocked(ipcService);
  mockedIpcService.invoke.mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog')
      return Promise.resolve({
        status: 'already-exists',
        selectedDirectory: 'D:/Audio/Музыка',
        snapshot: emptySnapshot,
      });
    if (channel === 'library:previewScan') return Promise.resolve(scanPreview);
    if (channel === 'library:previewImport')
      return Promise.resolve({ plan: { tags: [], tracks: [] }, fileCount: 0, scanErrors: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  mockedIpcService.on.mockReturnValue(jest.fn());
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
    refresh: () => Promise.resolve(),
  });
  return mockedIpcService;
};

beforeEach(() => {
  jest.clearAllMocks();
  const layoutState = useLayoutStore.getState();
  previousLayout = layoutState.layout;
  previousLayoutEditMode = layoutState.isLayoutEditMode;
  useLayoutStore.setState({ layout: floatingLayout, isLayoutEditMode: false });
  setupLibrary();
});

afterEach(() => {
  jest.restoreAllMocks();
  useLayoutStore.setState({
    layout: previousLayout,
    isLayoutEditMode: previousLayoutEditMode,
  });
});

test('routes the empty catalog rescan action through the floating workflow host', async () => {
  const mockedIpcService = jest.mocked(ipcService);
  await chooseEmptyLibrary();
  const user = userEvent.setup();
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать' }));
  await waitFor(() => {
    expect(
      mockedIpcService.invoke.mock.calls.some(([channel]) => channel === 'library:previewScan'),
    ).toBe(true);
  });
  expect(await screen.findByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
});

test('routes the empty catalog folder import action into the floating workflow host', async () => {
  await chooseEmptyLibrary();
  const user = userEvent.setup();
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Импортировать папку' }));
  const workflow = await screen.findByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });

  expect(within(workflow).getByRole('button', { name: 'Добавить папки…' })).toBeInTheDocument();
});

test('restores a hidden scan preview from the catalog lock action without losing its plan', async () => {
  await chooseEmptyLibrary();
  const user = userEvent.setup();
  render(<Harness />);

  await user.click(screen.getByRole('button', { name: 'Пересканировать' }));
  const review = await screen.findByRole('region', { name: 'Проверка изменений' });
  expect(within(review).getByText('song.mp3')).toBeInTheDocument();

  await user.click(
    screen.getByRole('button', { name: 'Скрыть окно импорта и сканирования медиатеки' }),
  );
  expect(screen.queryByRole('region', { name: 'Проверка изменений' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Перейти к операции' }));
  const restoredReview = await screen.findByRole('region', { name: 'Проверка изменений' });

  expect(within(restoredReview).getByText('song.mp3')).toBeInTheDocument();
  expect(screen.getByText('Редактирование недоступно до завершения операции.')).toBeInTheDocument();
});

test('keeps rescan reachable from a docked workflow for an empty selected catalog', async () => {
  const mockedIpcService = jest.mocked(ipcService);
  await chooseEmptyLibrary();
  useLayoutStore.setState({ layout: dockedLayout });
  const user = userEvent.setup();
  render(<Harness />);

  const workflow = await screen.findByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });
  await user.click(within(workflow).getByRole('button', { name: 'Пересканировать библиотеку' }));

  await waitFor(() => {
    expect(
      mockedIpcService.invoke.mock.calls.some(([channel]) => channel === 'library:previewScan'),
    ).toBe(true);
  });
  expect(await screen.findByRole('region', { name: 'Проверка изменений' })).toBeVisible();
});
