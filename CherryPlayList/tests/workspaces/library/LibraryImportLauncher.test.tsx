import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef } from 'react';

import { LibraryWorkflowWindowHost } from '../../../src/app/components/LibraryWorkflowWindowHost';
import type { Layout } from '../../../src/core/types/layout';
import { useLayoutStore } from '../../../src/shared/stores/layoutStore';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';
import { LibraryWorkflowWorkspaceView } from '../../../src/workspaces/libraryWorkflow/LibraryWorkflowWorkspaceView';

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

const createRect = (left: number, top: number, width: number, height: number): DOMRect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
  x: left,
  y: top,
  toJSON: () => undefined,
});

const LayoutControls: React.FC = () => {
  const layoutIsDocked = useLayoutStore(
    (state) => state.layout.rootZone.workspaceType === 'library-workflow',
  );

  return (
    <>
      <button type="button" onClick={() => useLayoutStore.setState({ layout: dockedLayout })}>
        Dock workflow
      </button>
      <button type="button" onClick={() => useLayoutStore.setState({ layout: floatingLayout })}>
        Undock workflow
      </button>
      {layoutIsDocked && <LibraryWorkflowWorkspaceView />}
    </>
  );
};

const TestApplication: React.FC = () => {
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
        <LayoutControls />
      </div>
    </LibraryWorkflowWindowHost>
  );
};

let previousLayout: Layout;
let previousLayoutEditMode: boolean;

beforeEach(() => {
  const layoutState = useLayoutStore.getState();
  previousLayout = layoutState.layout;
  previousLayoutEditMode = layoutState.isLayoutEditMode;
  useLayoutStore.setState({ layout: floatingLayout, isLayoutEditMode: false });
  useLibraryStore.setState({
    ready: true,
    snapshot: { tracks: [], tags: [], groups: [] },
    tracks: [
      {
        id: 'launcher-track',
        title: 'Track',
        artist: '',
        audioFileFormats: ['MP3'],
        audioFilePath: '/music/track.mp3',
        tags: [],
      },
    ],
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    error: null,
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    refresh: () => Promise.resolve(),
    chooseCatalog: () => Promise.resolve(undefined),
    importFile: () => Promise.resolve(),
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  useLayoutStore.setState({
    layout: previousLayout,
    isLayoutEditMode: previousLayoutEditMode,
  });
});

test('shows a single import launcher while floating and uses the docked panel as its only entry point', async () => {
  const user = userEvent.setup();
  render(<TestApplication />);

  const container = screen.getByTestId('layout-container');
  Object.defineProperties(container, {
    clientWidth: { configurable: true, value: 900 },
    clientHeight: { configurable: true, value: 700 },
  });
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === container) return createRect(0, 0, 900, 700);
    if (this.matches('[data-library-workflow-dock-anchor]')) {
      return createRect(100, 120, 620, 500);
    }
    return createRect(0, 0, 0, 0);
  });

  const floatingLauncher = screen.getByRole('button', { name: 'Открыть импорт' });
  expect(floatingLauncher).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Добавить аудиофайл' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Импорт файлов и папок…' })).not.toBeInTheDocument();

  await user.click(floatingLauncher);
  const workflow = await screen.findByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });
  expect(within(workflow).getByRole('button', { name: 'Добавить файлы…' })).toBeInTheDocument();
  expect(within(workflow).getByRole('button', { name: 'Добавить папки…' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Dock workflow' }));
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Открыть импорт' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' })).toBeVisible();
  });

  const dockedWorkflow = screen.getByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });
  expect(dockedWorkflow).toBeVisible();
  expect(
    within(dockedWorkflow).getByRole('button', { name: 'Добавить файлы…' }),
  ).toBeInTheDocument();
  expect(
    within(dockedWorkflow).getByRole('button', { name: 'Добавить папки…' }),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Undock workflow' }));
  expect(await screen.findByRole('button', { name: 'Открыть импорт' })).toBeVisible();
});
