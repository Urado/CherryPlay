import { useCallback, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

export interface FloatingPanelPoint {
  x: number;
  y: number;
}

export interface FloatingPanelMetrics {
  panelWidth: number;
  panelHeight: number;
  containerWidth: number;
  containerHeight: number;
}

interface DragState {
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

interface UseFloatingPanelDragParams {
  isDisabled: boolean;
  position: FloatingPanelPoint | null;
  defaultPosition: FloatingPanelPoint;
  measureMetrics: () => FloatingPanelMetrics | null;
  clampPosition: (x: number, y: number, metrics: FloatingPanelMetrics) => FloatingPanelPoint;
  commitPosition: (position: FloatingPanelPoint) => void;
  gripSelector: string;
  keyboardStep?: number;
  keyboardFastStep?: number;
}

export interface FloatingPanelDragApi {
  dragPosition: FloatingPanelPoint | null;
  handlePointerDown: (event: PointerEvent<HTMLElement>) => void;
  handlePointerMove: (event: PointerEvent<HTMLElement>) => void;
  finishPointer: (event: PointerEvent<HTMLElement>) => void;
  handleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

const getKeyboardDelta = (key: string, step: number): FloatingPanelPoint | null => {
  switch (key) {
    case 'ArrowLeft':
      return { x: -step, y: 0 };
    case 'ArrowRight':
      return { x: step, y: 0 };
    case 'ArrowUp':
      return { x: 0, y: -step };
    case 'ArrowDown':
      return { x: 0, y: step };
    default:
      return null;
  }
};

const shouldIgnoreDragStart = (target: EventTarget | null, gripSelector: string): boolean => {
  if (!(target instanceof Element)) return false;
  if (target.closest(gripSelector)) return false;
  return Boolean(
    target.closest('button, input, select, textarea, [role="button"], [data-no-drag="true"]'),
  );
};

export const useFloatingPanelDrag = ({
  isDisabled,
  position,
  defaultPosition,
  measureMetrics,
  clampPosition,
  commitPosition,
  gripSelector,
  keyboardStep = 12,
  keyboardFastStep = 36,
}: UseFloatingPanelDragParams): FloatingPanelDragApi => {
  const [dragPosition, setDragPosition] = useState<FloatingPanelPoint | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (isDisabled || event.button !== 0 || shouldIgnoreDragStart(event.target, gripSelector)) {
        return;
      }
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const origin = position ?? defaultPosition;
      setDragState({
        startX: event.clientX,
        startY: event.clientY,
        originX: origin.x,
        originY: origin.y,
      });
    },
    [defaultPosition, gripSelector, isDisabled, position],
  );

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (!dragState) return;
      const metrics = measureMetrics();
      if (!metrics) return;
      setDragPosition(
        clampPosition(
          dragState.originX + (event.clientX - dragState.startX),
          dragState.originY + (event.clientY - dragState.startY),
          metrics,
        ),
      );
    },
    [clampPosition, dragState, measureMetrics],
  );

  const finishPointer = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const activeDragState = dragState;
      setDragState(null);
      if (
        typeof event.currentTarget.hasPointerCapture === 'function' &&
        event.currentTarget.hasPointerCapture(event.pointerId)
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      setDragPosition(null);
      if (!activeDragState) return;

      const x = activeDragState.originX + (event.clientX - activeDragState.startX);
      const y = activeDragState.originY + (event.clientY - activeDragState.startY);
      const metrics = measureMetrics();
      commitPosition(metrics ? clampPosition(x, y, metrics) : { x, y });
    },
    [clampPosition, commitPosition, dragState, measureMetrics],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (isDisabled) return;
      const step = event.shiftKey ? keyboardFastStep : keyboardStep;
      const delta = getKeyboardDelta(event.key, step);
      if (!delta) return;
      event.preventDefault();
      const origin = dragPosition ?? position ?? defaultPosition;
      const metrics = measureMetrics();
      const next = metrics
        ? clampPosition(origin.x + delta.x, origin.y + delta.y, metrics)
        : { x: origin.x + delta.x, y: origin.y + delta.y };
      setDragPosition(next);
      commitPosition(next);
    },
    [
      clampPosition,
      commitPosition,
      defaultPosition,
      dragPosition,
      isDisabled,
      keyboardFastStep,
      keyboardStep,
      measureMetrics,
      position,
    ],
  );

  return { dragPosition, handlePointerDown, handlePointerMove, finishPointer, handleKeyDown };
};
