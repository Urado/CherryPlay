import {
  clampFloatingPosition,
  DEFAULT_EDGE_OFFSET_PX,
  KEYBOARD_DRAG_STEP_FAST_PX,
  KEYBOARD_DRAG_STEP_PX,
  type FloatingMetrics,
} from '@app/hooks/demoPlayerFloatingPositioning';
import { useFloatingPanelDrag } from '@app/hooks/useFloatingPanelDrag';
import type { FloatingPanelDragApi } from '@app/hooks/useFloatingPanelDrag';
import type { DemoPlayerFloatingPosition } from '@shared/stores/settingsStore';

interface UseDemoPlayerFloatingDragParams {
  isLayoutBlocked: boolean;
  resolvedFloatingPosition: DemoPlayerFloatingPosition | null;
  measurePanelAndContainer: () => FloatingMetrics | null;
  commitFloatingPosition: (position: DemoPlayerFloatingPosition) => void;
}

export interface DemoPlayerFloatingDragApi {
  dragPosition: DemoPlayerFloatingPosition | null;
  handleGripPointerDown: FloatingPanelDragApi['handlePointerDown'];
  handleGripPointerMove: FloatingPanelDragApi['handlePointerMove'];
  finishGripPointer: FloatingPanelDragApi['finishPointer'];
  handleGripKeyDown: FloatingPanelDragApi['handleKeyDown'];
}

export const useDemoPlayerFloatingDrag = ({
  isLayoutBlocked,
  resolvedFloatingPosition,
  measurePanelAndContainer,
  commitFloatingPosition,
}: UseDemoPlayerFloatingDragParams): DemoPlayerFloatingDragApi => {
  const drag = useFloatingPanelDrag({
    isDisabled: isLayoutBlocked,
    position: resolvedFloatingPosition,
    defaultPosition: { x: DEFAULT_EDGE_OFFSET_PX, y: DEFAULT_EDGE_OFFSET_PX },
    measureMetrics: measurePanelAndContainer,
    clampPosition: (x, y, metrics) => clampFloatingPosition(x, y, metrics),
    commitPosition: commitFloatingPosition,
    gripSelector: '.demo-player-panel__grip',
    keyboardStep: KEYBOARD_DRAG_STEP_PX,
    keyboardFastStep: KEYBOARD_DRAG_STEP_FAST_PX,
  });

  return {
    dragPosition: drag.dragPosition,
    handleGripPointerDown: drag.handlePointerDown,
    handleGripPointerMove: drag.handlePointerMove,
    finishGripPointer: drag.finishPointer,
    handleGripKeyDown: drag.handleKeyDown,
  };
};
