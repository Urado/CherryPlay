import { useCallback, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import type { FloatingPanelMetrics } from './useFloatingPanelDrag';

export interface FloatingPanelSize {
  width: number;
  height: number;
}

interface ResizeState {
  startX: number;
  startY: number;
  originWidth: number;
  originHeight: number;
}

interface UseFloatingPanelResizeParams {
  isDisabled: boolean;
  size: FloatingPanelSize | null;
  defaultSize: FloatingPanelSize;
  measureMetrics: () => FloatingPanelMetrics | null;
  clampSize: (size: FloatingPanelSize, metrics: FloatingPanelMetrics) => FloatingPanelSize;
  commitSize: (size: FloatingPanelSize) => void;
  horizontal?: boolean;
  vertical?: boolean;
  keyboardStep?: number;
  keyboardFastStep?: number;
}

export interface FloatingPanelResizeApi {
  resizeSize: FloatingPanelSize | null;
  handlePointerDown: (event: PointerEvent<HTMLElement>) => void;
  handlePointerMove: (event: PointerEvent<HTMLElement>) => void;
  finishPointer: (event: PointerEvent<HTMLElement>) => void;
  handleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export const useFloatingPanelResize = ({
  isDisabled,
  size,
  defaultSize,
  measureMetrics,
  clampSize,
  commitSize,
  horizontal = true,
  vertical = false,
  keyboardStep = 12,
  keyboardFastStep = 36,
}: UseFloatingPanelResizeParams): FloatingPanelResizeApi => {
  const [resizeState, setResizeState] = useState<ResizeState | null>(null);
  const [resizeSize, setResizeSize] = useState<FloatingPanelSize | null>(null);

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (isDisabled || event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const metrics = measureMetrics();
      const origin = size ?? defaultSize;
      setResizeState({
        startX: event.clientX,
        startY: event.clientY,
        originWidth: origin.width || metrics?.panelWidth || 1,
        originHeight: origin.height || metrics?.panelHeight || 1,
      });
    },
    [defaultSize, isDisabled, measureMetrics, size],
  );

  const calculateSize = useCallback(
    (state: ResizeState, clientX: number, clientY: number): FloatingPanelSize => {
      const rawSize = {
        width: state.originWidth + (horizontal ? clientX - state.startX : 0),
        height: state.originHeight + (vertical ? clientY - state.startY : 0),
      };
      const metrics = measureMetrics();
      return metrics ? clampSize(rawSize, metrics) : rawSize;
    },
    [clampSize, horizontal, measureMetrics, vertical],
  );

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (resizeState) {
        setResizeSize(calculateSize(resizeState, event.clientX, event.clientY));
      }
    },
    [calculateSize, resizeState],
  );

  const finishPointer = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const activeResizeState = resizeState;
      setResizeState(null);
      if (
        typeof event.currentTarget.hasPointerCapture === 'function' &&
        event.currentTarget.hasPointerCapture(event.pointerId)
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      setResizeSize(null);
      if (activeResizeState) {
        commitSize(calculateSize(activeResizeState, event.clientX, event.clientY));
      }
    },
    [calculateSize, commitSize, resizeState],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (isDisabled) return;
      const step = event.shiftKey ? keyboardFastStep : keyboardStep;
      const deltas: Record<string, FloatingPanelSize> = {
        ArrowLeft: { width: -step, height: 0 },
        ArrowRight: { width: step, height: 0 },
        ArrowUp: { width: 0, height: -step },
        ArrowDown: { width: 0, height: step },
      };
      const delta = deltas[event.key];
      if (!delta || (!horizontal && delta.width !== 0) || (!vertical && delta.height !== 0)) return;
      event.preventDefault();
      const origin = resizeSize ?? size ?? defaultSize;
      const next = {
        width: origin.width + delta.width,
        height: origin.height + delta.height,
      };
      const metrics = measureMetrics();
      const resolved = metrics ? clampSize(next, metrics) : next;
      commitSize(resolved);
    },
    [
      clampSize,
      commitSize,
      defaultSize,
      horizontal,
      isDisabled,
      keyboardFastStep,
      keyboardStep,
      measureMetrics,
      resizeSize,
      size,
      vertical,
    ],
  );

  return { resizeSize, handlePointerDown, handlePointerMove, finishPointer, handleKeyDown };
};
