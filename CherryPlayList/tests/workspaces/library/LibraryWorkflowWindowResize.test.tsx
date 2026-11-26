import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef } from 'react';

import {
  LibraryWorkflowWindowHost,
  useLibraryWorkflowWindow,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import type { Layout } from '../../../src/core/types/layout';
import { useLayoutStore } from '../../../src/shared/stores/layoutStore';
import { useSettingsStore } from '../../../src/shared/stores/settingsStore';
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

const isFloatingSize = (value: unknown): value is { width: number; height: number } =>
  typeof value === 'object' &&
  value !== null &&
  'width' in value &&
  typeof value.width === 'number' &&
  'height' in value &&
  typeof value.height === 'number';

const isFloatingSizeSetter = (
  value: unknown,
): value is (size: { width: number; height: number } | null) => void => typeof value === 'function';

const setStoredSize = (size: { width: number; height: number } | null) => {
  const setter: unknown = Reflect.get(
    useSettingsStore.getState(),
    'setLibraryWorkflowFloatingSize',
  );
  if (isFloatingSizeSetter(setter)) {
    setter(size);
  }
};

const getStoredSize = (): unknown =>
  Reflect.get(useSettingsStore.getState(), 'libraryWorkflowFloatingSize');

const WindowActions: React.FC = () => {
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

const ResizeApplication: React.FC = () => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, { onClose }) =>
        mode && workspaceId ? (
          <button type="button" onClick={onClose}>
            Hide workflow
          </button>
        ) : null
      }
    >
      <div ref={contentContainerRef} data-testid="layout-container">
        <WindowActions />
      </div>
    </LibraryWorkflowWindowHost>
  );
};

let previousLayout: Layout;
let previousLayoutEditMode: boolean;
let previousPosition: { x: number; y: number } | null;
let previousSize: unknown;
let viewport: { width: number; height: number };

beforeEach(() => {
  const layoutState = useLayoutStore.getState();
  previousLayout = layoutState.layout;
  previousLayoutEditMode = layoutState.isLayoutEditMode;
  useLayoutStore.setState({ layout: floatingLayout, isLayoutEditMode: false });

  const settings = useSettingsStore.getState();
  previousPosition = settings.libraryWorkflowFloatingPosition;
  previousSize = getStoredSize();
  settings.setLibraryWorkflowFloatingPosition(null);
  setStoredSize(null);
  viewport = { width: 900, height: 700 };
});

afterEach(() => {
  jest.restoreAllMocks();
  useLayoutStore.setState({
    layout: previousLayout,
    isLayoutEditMode: previousLayoutEditMode,
  });
  useSettingsStore.getState().setLibraryWorkflowFloatingPosition(previousPosition);
  setStoredSize(isFloatingSize(previousSize) ? previousSize : null);
});

const setupViewport = () => {
  const container = screen.getByTestId('layout-container');
  Object.defineProperties(container, {
    clientWidth: { configurable: true, get: () => viewport.width },
    clientHeight: { configurable: true, get: () => viewport.height },
  });
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === container) {
      return createRect(0, 0, viewport.width, viewport.height);
    }
    if (this.matches('[data-library-workflow-dock-anchor]')) {
      return createRect(100, 150, 600, 500);
    }
    if (this.matches('.library-workflow-window')) {
      const left = Number.parseFloat(this.style.left) || 0;
      const top = Number.parseFloat(this.style.top) || 0;
      const width = Number.parseFloat(this.style.width) || 0;
      const height = Number.parseFloat(this.style.height) || 0;
      return createRect(left, top, width, height);
    }
    return createRect(0, 0, 0, 0);
  });
  return container;
};

test('keyboard resize clamps the window but restores its preferred size across viewport and layout changes', async () => {
  const user = userEvent.setup();
  render(<ResizeApplication />);
  const container = setupViewport();

  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  const panel = screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' });
  const resizeHandle = screen.getByRole('button', {
    name: 'Изменить размер окна импорта и сканирования медиатеки',
  });

  act(() => {
    resizeHandle.focus();
  });
  await user.keyboard('{ArrowRight}{ArrowDown}');

  await waitFor(() => {
    expect(panel).toHaveStyle({ width: '692px', height: '572px' });
  });
  expect(getStoredSize()).toEqual({ width: 692, height: 572 });

  viewport = { width: 500, height: 400 };
  fireEvent(window, new Event('resize'));

  await waitFor(() => {
    expect(panel).toHaveStyle({ width: '476px', height: '376px' });
  });
  expect(getStoredSize()).toEqual({ width: 692, height: 572 });

  viewport = { width: 900, height: 700 };
  fireEvent(window, new Event('resize'));
  await waitFor(() => {
    expect(panel).toHaveStyle({ width: '692px', height: '572px' });
  });

  await user.click(screen.getByRole('button', { name: 'Dock workflow' }));
  await waitFor(() => {
    expect(panel).toHaveStyle({ left: '100px', top: '150px', width: '600px', height: '500px' });
  });
  expect(getStoredSize()).toEqual({ width: 692, height: 572 });

  await user.click(screen.getByRole('button', { name: 'Undock workflow' }));
  await waitFor(() => {
    expect(screen.getByTestId('workflow-placement')).toHaveTextContent('floating');
    expect(panel).toHaveStyle({ width: '692px', height: '572px' });
  });

  await user.click(screen.getByRole('button', { name: 'Hide workflow' }));
  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  expect(screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' })).toHaveStyle({
    width: '692px',
    height: '572px',
  });
  expect(container).toBeInTheDocument();
});
