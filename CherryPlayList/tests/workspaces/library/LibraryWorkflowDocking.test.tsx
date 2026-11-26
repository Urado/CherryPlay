import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef, useState } from 'react';

import {
  LibraryWorkflowWindowHost,
  useLibraryWorkflowWindow,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import type { Layout } from '../../../src/core/types/layout';
import { useLayoutStore } from '../../../src/shared/stores/layoutStore';
import { LibraryWorkflowWorkspaceView } from '../../../src/workspaces/libraryWorkflow/LibraryWorkflowWorkspaceView';

const floatingLayout: Layout = {
  version: 1,
  rootZone: {
    id: 'playlist-zone',
    type: 'workspace',
    workspaceId: 'default-playlist-workspace',
    workspaceType: 'playlist',
    size: 100,
  },
};

const dockedLayout: Layout = {
  version: 1,
  rootZone: {
    id: 'library-workflow-zone',
    type: 'workspace',
    workspaceId: 'library-workflow-workspace',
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

const WorkflowDraft: React.FC = () => {
  const [draft, setDraft] = useState('');

  return (
    <label>
      Scan draft
      <input value={draft} onChange={(event) => setDraft(event.target.value)} />
    </label>
  );
};

const LayoutControls: React.FC = () => {
  const { isDocked, openLibraryWorkflow } = useLibraryWorkflowWindow();
  const layoutIsDocked = useLayoutStore(
    (state) => state.layout.rootZone.workspaceType === 'library-workflow',
  );

  return (
    <>
      <button type="button" onClick={() => openLibraryWorkflow('scan', 'library')}>
        Open scan
      </button>
      <button type="button" onClick={() => useLayoutStore.setState({ layout: dockedLayout })}>
        Dock workflow
      </button>
      <button type="button" onClick={() => useLayoutStore.setState({ layout: floatingLayout })}>
        Undock workflow
      </button>
      <div data-testid="workflow-placement">
        {isDocked && layoutIsDocked ? 'docked' : 'floating'}
      </div>
      {layoutIsDocked && <LibraryWorkflowWorkspaceView />}
    </>
  );
};

const TestApplication: React.FC = () => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, { onClose }) =>
        mode && workspaceId ? (
          <div>
            <WorkflowDraft />
            <button type="button" onClick={onClose}>
              Hide workflow
            </button>
          </div>
        ) : null
      }
    >
      <div ref={contentContainerRef} data-testid="layout-container">
        <LayoutControls />
      </div>
    </LibraryWorkflowWindowHost>
  );
};

let previousLayout: Layout;
let previousLayoutEditMode: boolean;

beforeEach(() => {
  const state = useLayoutStore.getState();
  previousLayout = state.layout;
  previousLayoutEditMode = state.isLayoutEditMode;
  useLayoutStore.setState({ layout: floatingLayout, isLayoutEditMode: false });
});

afterEach(() => {
  jest.restoreAllMocks();
  useLayoutStore.setState({
    layout: previousLayout,
    isLayoutEditMode: previousLayoutEditMode,
  });
});

test('preserves the active window and draft while docking and returning to floating mode', async () => {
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
    if (this === container) {
      return createRect(0, 0, 900, 700);
    }
    if (this.matches('[data-library-workflow-dock-anchor]')) {
      return createRect(100, 150, 600, 500);
    }
    return createRect(0, 0, 0, 0);
  });

  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  await user.type(screen.getByRole('textbox', { name: 'Scan draft' }), 'pending scan');
  await user.click(screen.getByRole('button', { name: 'Hide workflow' }));
  expect(
    screen.queryByRole('region', { name: 'Импорт и сканирование медиатеки' }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Dock workflow' }));

  const region = await screen.findByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });
  await waitFor(() => {
    expect(region).toHaveStyle({ left: '100px', top: '150px', width: '600px', height: '500px' });
  });
  expect(screen.getByTestId('workflow-placement')).toHaveTextContent('docked');
  expect(screen.getByRole('textbox', { name: 'Scan draft' })).toHaveValue('pending scan');

  await user.click(screen.getByRole('button', { name: 'Undock workflow' }));
  await waitFor(() => {
    expect(screen.getByTestId('workflow-placement')).toHaveTextContent('floating');
    expect(region).toBeVisible();
  });
  expect(screen.getByRole('textbox', { name: 'Scan draft' })).toHaveValue('pending scan');
});
