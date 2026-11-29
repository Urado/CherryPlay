import { useFloatingPanelDrag } from '@app/hooks/useFloatingPanelDrag';
import type { FloatingPanelMetrics } from '@app/hooks/useFloatingPanelDrag';
import { useFloatingPanelResize } from '@app/hooks/useFloatingPanelResize';
import type { FloatingPanelSize } from '@app/hooks/useFloatingPanelResize';
import { IconButton } from '@cherryplay/components';
import { LIBRARY_WORKSPACE_ID } from '@core/constants/workspace';
import type { WorkspaceId } from '@core/types/workspace';
import CloseIcon from '@mui/icons-material/Close';
import DragHandleIcon from '@mui/icons-material/DragHandle';
import { useLayoutStore, useSettingsStore } from '@shared/stores';
import { useDemoPlayerStore } from '@shared/stores/demoPlayerStore';
import { collectWorkspaceTypes } from '@shared/utils/layoutWorkspaceOperations';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, FC, ReactNode, RefObject } from 'react';

export type LibraryWorkflowMode = 'scan' | 'import-folder';

export interface LibraryWorkflowWindowControls {
  onClose: () => void;
  onOpenMode: (mode: LibraryWorkflowMode) => boolean;
  onReturnToIdle: () => void;
  onModeLockChange: (locked: boolean) => void;
}

export interface LibraryWorkflowWindowContextValue {
  openLibraryWorkflow: (mode: LibraryWorkflowMode | null, workspaceId: WorkspaceId) => boolean;
  closeLibraryWorkflow: () => void;
  isOpen: boolean;
  isDocked: boolean;
  mode: LibraryWorkflowMode | null;
  modeLocked: boolean;
}

export interface LibraryWorkflowWindowHostProps {
  contentContainerRef: RefObject<HTMLElement | null>;
  renderContent: (
    mode: LibraryWorkflowMode | null,
    workspaceId: WorkspaceId | null,
    controls: LibraryWorkflowWindowControls,
  ) => ReactNode;
  children: ReactNode;
}

interface Position {
  x: number;
  y: number;
}

interface WindowBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ContainerSize {
  width: number;
  height: number;
}

const WINDOW_EDGE_GAP = 12;
const WINDOW_DEFAULT_WIDTH = 680;
const WINDOW_DEFAULT_HEIGHT = 560;
const WINDOW_MIN_WIDTH = 320;
const WINDOW_MIN_HEIGHT = 240;

const LibraryWorkflowWindowContext = createContext<LibraryWorkflowWindowContextValue | null>(null);

export const useOptionalLibraryWorkflowWindow = (): LibraryWorkflowWindowContextValue | null =>
  useContext(LibraryWorkflowWindowContext);

export const useLibraryWorkflowWindow = (): LibraryWorkflowWindowContextValue => {
  const context = useOptionalLibraryWorkflowWindow();
  if (!context) {
    throw new Error('useLibraryWorkflowWindow must be used within LibraryWorkflowWindowHost');
  }
  return context;
};

const clampPosition = (
  position: Position,
  container: HTMLElement,
  panel: HTMLElement,
): Position => {
  const maxLeft = Math.max(
    WINDOW_EDGE_GAP,
    container.clientWidth - panel.offsetWidth - WINDOW_EDGE_GAP,
  );
  const maxTop = Math.max(
    WINDOW_EDGE_GAP,
    container.clientHeight - panel.offsetHeight - WINDOW_EDGE_GAP,
  );

  return {
    x: Math.max(WINDOW_EDGE_GAP, Math.min(maxLeft, position.x)),
    y: Math.max(WINDOW_EDGE_GAP, Math.min(maxTop, position.y)),
  };
};

const positionsEqual = (left: Position, right: Position): boolean => {
  return left.x === right.x && left.y === right.y;
};

const clampFloatingSize = (
  size: FloatingPanelSize,
  containerSize: ContainerSize,
): FloatingPanelSize => {
  const maxWidth = Math.max(0, containerSize.width - WINDOW_EDGE_GAP * 2);
  const maxHeight = Math.max(0, containerSize.height - WINDOW_EDGE_GAP * 2);
  const minWidth = Math.min(WINDOW_MIN_WIDTH, maxWidth);
  const minHeight = Math.min(WINDOW_MIN_HEIGHT, maxHeight);
  return {
    width: Math.max(minWidth, Math.min(maxWidth, size.width)),
    height: Math.max(minHeight, Math.min(maxHeight, size.height)),
  };
};

const resolveDefaultFloatingBounds = (
  container: HTMLElement,
  containerSize: ContainerSize,
  preferredSize: FloatingPanelSize,
  demoPlayerVisible: boolean,
): WindowBounds => {
  const { width, height: preferredHeight } = clampFloatingSize(preferredSize, containerSize);
  const maximumHeight = Math.max(0, containerSize.height - WINDOW_EDGE_GAP * 2);
  const demoPanel = demoPlayerVisible
    ? container.querySelector<HTMLElement>('.demo-player-panel--floating')
    : null;

  if (!demoPanel) {
    return {
      left: WINDOW_EDGE_GAP,
      top: WINDOW_EDGE_GAP,
      width,
      height: preferredHeight,
    };
  }

  const containerRect = container.getBoundingClientRect();
  const demoRect = demoPanel.getBoundingClientRect();
  if (demoRect.width <= 0 || demoRect.height <= 0) {
    return {
      left: WINDOW_EDGE_GAP,
      top: WINDOW_EDGE_GAP,
      width,
      height: preferredHeight,
    };
  }

  const topBelowDemo = demoRect.bottom - containerRect.top + WINDOW_EDGE_GAP;
  const belowHeight = containerSize.height - topBelowDemo - WINDOW_EDGE_GAP;
  if (belowHeight >= Math.min(WINDOW_MIN_HEIGHT, maximumHeight)) {
    return {
      left: WINDOW_EDGE_GAP,
      top: topBelowDemo,
      width,
      height: Math.min(preferredHeight, belowHeight),
    };
  }

  const spaceLeft = demoRect.left - containerRect.left - WINDOW_EDGE_GAP * 2;
  const spaceRight =
    containerSize.width - (demoRect.right - containerRect.left) - WINDOW_EDGE_GAP * 2;
  const useLeftSide = spaceLeft >= spaceRight;
  const sideWidth = Math.max(spaceLeft, spaceRight);

  if (sideWidth >= Math.min(WINDOW_MIN_WIDTH, width)) {
    return {
      left: useLeftSide ? WINDOW_EDGE_GAP : demoRect.right - containerRect.left + WINDOW_EDGE_GAP,
      top: WINDOW_EDGE_GAP,
      width: Math.min(width, sideWidth),
      height: preferredHeight,
    };
  }

  const visibleHeaderHeight = Math.min(48, maximumHeight);
  const maximumTop = Math.max(
    WINDOW_EDGE_GAP,
    containerSize.height - WINDOW_EDGE_GAP - visibleHeaderHeight,
  );
  const top = Math.min(topBelowDemo, maximumTop);

  return {
    left: WINDOW_EDGE_GAP,
    top,
    width,
    height: Math.max(0, Math.min(preferredHeight, containerSize.height - top - WINDOW_EDGE_GAP)),
  };
};

export const LibraryWorkflowWindowHost: FC<LibraryWorkflowWindowHostProps> = ({
  contentContainerRef,
  renderContent,
  children,
}) => {
  const layout = useLayoutStore((state) => state.layout);
  const isLayoutBlocked = useLayoutStore((state) => state.isLayoutEditMode);
  const workspaceTypes = collectWorkspaceTypes(layout.rootZone);
  const hasDemoPlayerWorkspace = workspaceTypes.has('demo-player');
  const isDocked = workspaceTypes.has('library-workflow');
  const currentDemoTrack = useDemoPlayerStore((state) => state.currentTrack);
  const demoPlayerStatus = useDemoPlayerStore((state) => state.status);
  const demoPlayerVisible =
    !hasDemoPlayerWorkspace &&
    (currentDemoTrack !== null || demoPlayerStatus === 'playing' || demoPlayerStatus === 'loading');
  const savedPosition = useSettingsStore((state) => state.libraryWorkflowFloatingPosition);
  const setSavedPosition = useSettingsStore((state) => state.setLibraryWorkflowFloatingPosition);
  const savedSize = useSettingsStore((state) => state.libraryWorkflowFloatingSize);
  const setSavedSize = useSettingsStore((state) => state.setLibraryWorkflowFloatingSize);
  const panelRef = useRef<HTMLElement>(null);
  const wasDockedRef = useRef(isDocked);
  const openerRef = useRef<HTMLElement | null>(null);
  const focusOnOpenRef = useRef(false);
  const [mode, setMode] = useState<LibraryWorkflowMode | null>(null);
  const [workspaceId, setWorkspaceId] = useState<WorkspaceId | null>(LIBRARY_WORKSPACE_ID);
  const [wasOpened, setWasOpened] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [modeLocked, setModeLocked] = useState(false);
  const [position, setPosition] = useState<Position | null>(savedPosition);
  const [dockBounds, setDockBounds] = useState<WindowBounds | null>(null);
  const [containerSize, setContainerSize] = useState<ContainerSize>({
    width: 0,
    height: 0,
  });

  const isVisible = isDocked || isOpen;
  const shouldMountContent = wasOpened || isDocked;
  const container = contentContainerRef.current;
  const preferredSize = savedSize ?? {
    width: WINDOW_DEFAULT_WIDTH,
    height: WINDOW_DEFAULT_HEIGHT,
  };
  const defaultFloatingBounds = container
    ? resolveDefaultFloatingBounds(container, containerSize, preferredSize, demoPlayerVisible)
    : {
        left: WINDOW_EDGE_GAP,
        top: WINDOW_EDGE_GAP,
        width: 0,
        height: 0,
      };
  const baseFloatingSize =
    position === null
      ? { width: defaultFloatingBounds.width, height: defaultFloatingBounds.height }
      : clampFloatingSize(preferredSize, containerSize);

  const measureMetrics = useCallback((): FloatingPanelMetrics | null => {
    const currentContainer = contentContainerRef.current;
    const panel = panelRef.current;
    if (!currentContainer || !panel) return null;
    return {
      panelWidth: panel.offsetWidth,
      panelHeight: panel.offsetHeight,
      containerWidth: currentContainer.clientWidth,
      containerHeight: currentContainer.clientHeight,
    };
  }, [contentContainerRef]);

  const commitPosition = useCallback(
    (next: Position) => {
      setPosition(next);
      setSavedPosition(next);
    },
    [setSavedPosition],
  );

  const drag = useFloatingPanelDrag({
    isDisabled: isDocked || isLayoutBlocked,
    position,
    defaultPosition: { x: defaultFloatingBounds.left, y: defaultFloatingBounds.top },
    measureMetrics: measureMetrics,
    clampPosition: (x, y, metrics) => {
      if (metrics.containerWidth <= 0 || metrics.containerHeight <= 0) return { x, y };
      return {
        x: Math.max(
          WINDOW_EDGE_GAP,
          Math.min(metrics.containerWidth - metrics.panelWidth - WINDOW_EDGE_GAP, x),
        ),
        y: Math.max(
          WINDOW_EDGE_GAP,
          Math.min(metrics.containerHeight - metrics.panelHeight - WINDOW_EDGE_GAP, y),
        ),
      };
    },
    commitPosition,
    gripSelector: '.library-workflow-window__grip',
  });

  const resize = useFloatingPanelResize({
    isDisabled: isDocked || isLayoutBlocked,
    size: baseFloatingSize,
    defaultSize: { width: WINDOW_DEFAULT_WIDTH, height: WINDOW_DEFAULT_HEIGHT },
    measureMetrics,
    clampSize: (size, metrics) => {
      const origin = position ?? {
        x: defaultFloatingBounds.left,
        y: defaultFloatingBounds.top,
      };
      return clampFloatingSize(size, {
        width: Math.max(0, metrics.containerWidth - origin.x - WINDOW_EDGE_GAP),
        height: Math.max(0, metrics.containerHeight - origin.y - WINDOW_EDGE_GAP),
      });
    },
    commitSize: setSavedSize,
    horizontal: true,
    vertical: true,
  });

  useEffect(() => {
    if (wasDockedRef.current && !isDocked && mode !== null) {
      setIsOpen(true);
    }
    wasDockedRef.current = isDocked;
  }, [isDocked, mode]);

  useEffect(() => {
    if (position === null && savedPosition) {
      setPosition(savedPosition);
    }
  }, [position, savedPosition]);

  const measureDockBounds = useCallback((): WindowBounds | null => {
    const currentContainer = contentContainerRef.current;
    const anchor = currentContainer?.querySelector<HTMLElement>(
      '[data-library-workflow-dock-anchor]',
    );
    if (!currentContainer || !anchor) {
      return null;
    }

    const containerRect = currentContainer.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    return {
      left: anchorRect.left - containerRect.left,
      top: anchorRect.top - containerRect.top,
      width: anchorRect.width,
      height: anchorRect.height,
    };
  }, [contentContainerRef]);

  useEffect(() => {
    if (!isDocked || isLayoutBlocked) {
      setDockBounds(null);
      return;
    }

    const currentContainer = contentContainerRef.current;
    const anchor = currentContainer?.querySelector<HTMLElement>(
      '[data-library-workflow-dock-anchor]',
    );
    if (!currentContainer || !anchor) {
      return;
    }

    const updateBounds = () => {
      setContainerSize({
        width: currentContainer.clientWidth,
        height: currentContainer.clientHeight,
      });
      setDockBounds(measureDockBounds());
    };
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateBounds);
    observer?.observe(currentContainer);
    observer?.observe(anchor);
    window.addEventListener('resize', updateBounds);
    updateBounds();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [contentContainerRef, isDocked, isLayoutBlocked, layout, measureDockBounds]);

  useEffect(() => {
    const currentContainer = contentContainerRef.current;
    const panel = panelRef.current;
    if (!currentContainer || !panel || isDocked || !isVisible) {
      return;
    }

    const updateBounds = () => {
      setContainerSize((current) => {
        const next = {
          width: currentContainer.clientWidth,
          height: currentContainer.clientHeight,
        };
        return current.width === next.width && current.height === next.height ? current : next;
      });
      setPosition((current) => {
        if (!current) {
          return current;
        }
        const next = clampPosition(current, currentContainer, panel);
        return positionsEqual(current, next) ? current : next;
      });
    };
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateBounds);
    observer?.observe(currentContainer);
    observer?.observe(panel);
    window.addEventListener('resize', updateBounds);
    updateBounds();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [contentContainerRef, isDocked, isVisible]);

  useLayoutEffect(() => {
    if (!isVisible || !focusOnOpenRef.current) return;
    focusOnOpenRef.current = false;
    panelRef.current?.focus();
  }, [isVisible]);

  const openLibraryWorkflow = useCallback(
    (nextMode: LibraryWorkflowMode | null, nextWorkspaceId: WorkspaceId): boolean => {
      if (
        modeLocked &&
        nextMode !== null &&
        (mode !== nextMode || workspaceId !== nextWorkspaceId)
      ) {
        return false;
      }

      const trigger = document.activeElement;
      const panel = panelRef.current;
      if (trigger instanceof HTMLElement && !panel?.contains(trigger)) {
        openerRef.current = trigger;
        if (isVisible) panel?.focus();
        else focusOnOpenRef.current = true;
      }
      if (nextMode !== null) setMode(nextMode);
      if (!modeLocked) setWorkspaceId(nextWorkspaceId);
      setIsOpen(true);
      setWasOpened(true);
      return true;
    },
    [isVisible, mode, modeLocked, workspaceId],
  );

  const closeLibraryWorkflow = useCallback(() => {
    setIsOpen(false);
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        const panel = panelRef.current;
        const opener = openerRef.current;
        const focusTarget =
          opener?.isConnected && !panel?.contains(opener) ? opener : contentContainerRef.current;
        if (!focusTarget) {
          return;
        }
        if (focusTarget === contentContainerRef.current && !focusTarget.hasAttribute('tabindex')) {
          focusTarget.setAttribute('tabindex', '-1');
        }
        focusTarget.focus();
      });
    }
  }, [contentContainerRef]);

  const onOpenMode = useCallback(
    (nextMode: LibraryWorkflowMode): boolean => {
      return openLibraryWorkflow(nextMode, workspaceId ?? LIBRARY_WORKSPACE_ID);
    },
    [openLibraryWorkflow, workspaceId],
  );

  const onReturnToIdle = useCallback(() => {
    setMode(null);
    setModeLocked(false);
  }, []);

  const controls = useMemo<LibraryWorkflowWindowControls>(
    () => ({
      onClose: closeLibraryWorkflow,
      onOpenMode,
      onReturnToIdle,
      onModeLockChange: setModeLocked,
    }),
    [closeLibraryWorkflow, onOpenMode, onReturnToIdle],
  );

  const contextValue = useMemo<LibraryWorkflowWindowContextValue>(
    () => ({
      openLibraryWorkflow,
      closeLibraryWorkflow,
      isOpen,
      isDocked,
      mode,
      modeLocked,
    }),
    [closeLibraryWorkflow, isDocked, isOpen, mode, modeLocked, openLibraryWorkflow],
  );

  const floatingPosition = drag.dragPosition ??
    position ?? {
      x: defaultFloatingBounds.left,
      y: defaultFloatingBounds.top,
    };
  const floatingSize = resize.resizeSize ?? baseFloatingSize;
  const shouldRender = shouldMountContent && (isDocked || isOpen);
  const panelStyle: CSSProperties = !shouldRender
    ? { display: 'none' }
    : isDocked
      ? dockBounds
        ? {
            position: 'absolute' as const,
            left: dockBounds.left,
            top: dockBounds.top,
            width: dockBounds.width,
            height: dockBounds.height,
            visibility: 'visible' as const,
          }
        : { display: 'none' }
      : {
          position: 'absolute' as const,
          left: floatingPosition.x,
          top: floatingPosition.y,
          width: floatingSize.width,
          height: floatingSize.height,
          visibility: 'visible' as const,
        };

  return (
    <LibraryWorkflowWindowContext.Provider value={contextValue}>
      {children}
      <div className="library-workflow-window-host">
        {shouldMountContent && (
          <section
            ref={panelRef}
            className={[
              'library-workflow-window',
              isDocked ? 'library-workflow-window--docked' : null,
              isLayoutBlocked ? 'library-workflow-window--layout-blocked' : null,
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label="Импорт и сканирование медиатеки"
            tabIndex={-1}
            style={shouldRender ? panelStyle : { display: 'none' }}
          >
            <header
              className="library-workflow-window__header"
              onPointerDown={drag.handlePointerDown}
              onPointerMove={drag.handlePointerMove}
              onPointerUp={drag.finishPointer}
              onPointerCancel={drag.finishPointer}
            >
              {!isDocked && (
                <IconButton
                  type="button"
                  className="library-workflow-window__grip"
                  aria-label="Переместить окно импорта и сканирования медиатеки"
                  title="Переместить окно (стрелки; Shift+стрелки — большой шаг)"
                  onKeyDown={drag.handleKeyDown}
                  disabled={isLayoutBlocked}
                  variant="ghost"
                  size="sm"
                  borderless
                  icon={<DragHandleIcon fontSize="small" aria-hidden />}
                />
              )}
              <span className="library-workflow-window__title">
                Импорт и сканирование медиатеки
              </span>
              {!isDocked && (
                <IconButton
                  type="button"
                  className="floating-panel-resize-handle floating-panel-resize-handle--south-east library-workflow-window__resize-handle"
                  aria-label="Изменить размер окна импорта и сканирования медиатеки"
                  aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
                  title="Изменить размер окна (стрелки; Shift+стрелки — большой шаг)"
                  onKeyDown={resize.handleKeyDown}
                  onPointerDown={resize.handlePointerDown}
                  onPointerMove={resize.handlePointerMove}
                  onPointerUp={resize.finishPointer}
                  onPointerCancel={resize.finishPointer}
                  disabled={isLayoutBlocked}
                  variant="ghost"
                  size="sm"
                  borderless
                  icon={<DragHandleIcon fontSize="small" aria-hidden />}
                />
              )}
              {!isDocked && (
                <IconButton
                  type="button"
                  className="library-workflow-window__close"
                  aria-label="Скрыть окно импорта и сканирования медиатеки"
                  title="Скрыть окно, сохранив текущую работу"
                  onClick={closeLibraryWorkflow}
                  disabled={isLayoutBlocked}
                  variant="ghost"
                  size="sm"
                  borderless
                  icon={<CloseIcon fontSize="small" aria-hidden />}
                />
              )}
            </header>
            <div className="library-workflow-window__content" inert={isLayoutBlocked || undefined}>
              {renderContent(mode, workspaceId, controls)}
            </div>
          </section>
        )}
      </div>
    </LibraryWorkflowWindowContext.Provider>
  );
};
