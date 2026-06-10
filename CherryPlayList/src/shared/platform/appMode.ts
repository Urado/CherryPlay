import { getPlatformAppMode, isPlatformInitialized } from './platformContext';
import type { AppMode } from './types';

export function getAppMode(): AppMode {
  const fromPlatform = getPlatformAppMode();
  if (fromPlatform) {
    return fromPlatform;
  }

  if (typeof window !== 'undefined' && typeof window.api !== 'undefined') {
    return 'electron';
  }

  // Pre-bootstrap: browser without preload bridge is web demo; Node/tests without window stay electron.
  if (typeof window !== 'undefined') {
    return 'demo';
  }

  return 'electron';
}

/** True when running in Electron with the real preload bridge (not web demo). */
export function isNativePlatformAvailable(): boolean {
  if (isPlatformInitialized()) {
    return getAppMode() === 'electron';
  }

  return typeof window !== 'undefined' && typeof window.api !== 'undefined';
}
