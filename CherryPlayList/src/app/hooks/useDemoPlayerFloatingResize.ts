import {
  clampFloatingSize,
  FALLBACK_PANEL_WIDTH_PX,
  FLOATING_PANEL_FIXED_HEIGHT_PX,
  type FloatingMetrics,
} from '@app/hooks/demoPlayerFloatingPositioning';
import { useFloatingPanelResize } from '@app/hooks/useFloatingPanelResize';
import type { FloatingPanelResizeApi } from '@app/hooks/useFloatingPanelResize';
import type { DemoPlayerFloatingSize } from '@shared/stores/settingsStore';

interface UseDemoPlayerFloatingResizeParams {
  isLayoutBlocked: boolean;
  floatingSize: DemoPlayerFloatingSize | null;
  measurePanelAndContainer: () => FloatingMetrics | null;
  commitFloatingSize: (size: DemoPlayerFloatingSize) => void;
}

export interface DemoPlayerFloatingResizeApi {
  resizeSize: DemoPlayerFloatingSize | null;
  handleResizePointerDown: FloatingPanelResizeApi['handlePointerDown'];
  handleResizePointerMove: FloatingPanelResizeApi['handlePointerMove'];
  finishResizePointer: FloatingPanelResizeApi['finishPointer'];
}

export const useDemoPlayerFloatingResize = ({
  isLayoutBlocked,
  floatingSize,
  measurePanelAndContainer,
  commitFloatingSize,
}: UseDemoPlayerFloatingResizeParams): DemoPlayerFloatingResizeApi => {
  const resize = useFloatingPanelResize({
    isDisabled: isLayoutBlocked,
    size: floatingSize,
    defaultSize: { width: FALLBACK_PANEL_WIDTH_PX, height: FLOATING_PANEL_FIXED_HEIGHT_PX },
    measureMetrics: measurePanelAndContainer,
    clampSize: ({ width }, metrics) =>
      clampFloatingSize(
        width,
        FLOATING_PANEL_FIXED_HEIGHT_PX,
        metrics.containerWidth,
        metrics.containerHeight,
      ),
    commitSize: commitFloatingSize,
    horizontal: true,
    vertical: false,
  });

  return {
    resizeSize: resize.resizeSize,
    handleResizePointerDown: resize.handlePointerDown,
    handleResizePointerMove: resize.handlePointerMove,
    finishResizePointer: resize.finishPointer,
  };
};
