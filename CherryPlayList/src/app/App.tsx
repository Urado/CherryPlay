import { NotificationContainer } from '@shared/components';
import { initializeServerConfig } from '@shared/config';
import { useTrackItemSize } from '@shared/hooks';
import { getAppMode, usePlatformCapabilities } from '@shared/platform';
import { authService } from '@shared/services/authService';
import { initializeShortcuts } from '@shared/shortcuts';
import {
  useLayoutStore,
  useUIStore,
  useGlobalHistoryStore,
  useSettingsStore,
  useAuthStore,
  initializeGlobalHistory,
  initializeProjectStoreHistory,
} from '@shared/stores';
import { clearExpiredAuthSession } from '@shared/utils/authSession';
import { isTokenExpiringSoon, getDaysUntilExpiration } from '@shared/utils/tokenUtils';
import { LibraryWorkflowContent } from '@workspaces/library/LibraryWorkflowContent';
import { TrackSettingsModal } from '@workspaces/player/TrackSettingsModal';
import React, { useEffect, useRef } from 'react';

import { initializeAuthCallbackBootstrap } from './authCallbackBootstrap';
import { AccountModal } from './components/AccountModal';
import { AimpIntegrationController } from './components/AimpIntegrationController';
import { AppFooter } from './components/AppFooter';
import { AppHeader } from './components/AppHeader';
import { CherryPlayStreamingController } from './components/CherryPlayStreamingController';
import { DemoModeBanner } from './components/DemoModeBanner';
import { DemoPlayerShell } from './components/DemoPlayerShell';
import { DialogHost } from './components/DialogHost';
import { ExportModal } from './components/ExportModal';
import { LayoutWorkspaceArea } from './components/LayoutWorkspaceArea';
import { LibraryWorkflowWindowHost } from './components/LibraryWorkflowWindowHost';
import { LinkPartyModal } from './components/LinkPartyModal';
import { PartySettingsModal } from './components/PartySettingsModal';
import { SettingsModal } from './components/SettingsModal';
import { useWindowMinSize } from './hooks';
import { requestExitEditMode } from './hooks/useWorkspaceDirtyGuard';

const App: React.FC = () => {
  const isLayoutEditMode = useLayoutStore((state) => state.isLayoutEditMode);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isDemoMode = getAppMode() === 'demo';
  const { supportsAimpWorkspace, supportsRealAuth } = usePlatformCapabilities();
  const appContentRef = useRef<HTMLDivElement>(null);
  const layoutHostRef = useRef<HTMLDivElement>(null);

  useWindowMinSize(layoutHostRef);

  useEffect(() => {
    if (isDemoMode) {
      document.title = 'CherryPashkaParty (Demo)';
    }

    initializeProjectStoreHistory();
    initializeGlobalHistory();

    initializeServerConfig().catch((error: unknown) => {
      console.warn('Failed to initialize server config:', error);
    });

    initializeAuthCallbackBootstrap();

    initializeShortcuts(() => useSettingsStore.getState().keyBindings, {
      isShortcutsBlocked: () => useLayoutStore.getState().isLayoutEditMode,
    });

    useGlobalHistoryStore.getState().registerErrorHandler((message) => {
      useUIStore.getState().addNotification({
        type: 'error',
        message,
        duration: 5000,
      });
    });

    if (!supportsRealAuth) {
      return;
    }

    const checkAuthOnStart = async () => {
      const token = accessToken;
      if (!token) {
        return;
      }

      if (clearExpiredAuthSession(token)) {
        console.warn('[App] Token expired on startup, clearing auth');
        return;
      }

      if (isTokenExpiringSoon(token, 7)) {
        const daysLeft = getDaysUntilExpiration(token);
        if (daysLeft !== null && daysLeft > 0) {
          useUIStore.getState().addNotification({
            type: 'warning',
            message: `Ваш токен авторизации истечет через ${daysLeft} ${daysLeft === 1 ? 'день' : 'дней'}. Пожалуйста, войдите снова.`,
            duration: 10000,
          });
        }
      }

      try {
        await authService.getCurrentOrganizer();
      } catch (error) {
        console.warn('[App] Token validation failed on startup:', error);
      }
    };

    void checkAuthOnStart();
  }, [accessToken, isDemoMode, supportsRealAuth]);

  useTrackItemSize();

  useEffect(() => {
    if (!isLayoutEditMode) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          active.classList.contains('workspace-pill__rename-input')
        ) {
          return;
        }

        event.preventDefault();
        const { openLayoutEditPickerKey, setOpenLayoutEditPickerKey } = useLayoutStore.getState();
        if (openLayoutEditPickerKey !== null) {
          setOpenLayoutEditPickerKey(null);
          return;
        }
        requestExitEditMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isLayoutEditMode]);

  return (
    <CherryPlayStreamingController>
      <div className="app">
        {isDemoMode && <DemoModeBanner />}
        <AppHeader />
        <div ref={appContentRef} className="app-content">
          <LibraryWorkflowWindowHost
            contentContainerRef={appContentRef}
            renderContent={(mode, workspaceId, controls) => (
              <LibraryWorkflowContent mode={mode} workspaceId={workspaceId} controls={controls} />
            )}
          >
            <div ref={layoutHostRef} className="app-content-main">
              <LayoutWorkspaceArea />
            </div>
            <div className="demo-player-shell-host">
              <DemoPlayerShell contentContainerRef={appContentRef} />
            </div>
          </LibraryWorkflowWindowHost>
        </div>
        {supportsAimpWorkspace && <AimpIntegrationController />}
        <SettingsModal />
        <ExportModal />
        <LinkPartyModal />
        <PartySettingsModal />
        <TrackSettingsModal />
        <AccountModal />
        <NotificationContainer />
        <DialogHost />
        <AppFooter />
      </div>
    </CherryPlayStreamingController>
  );
};

export default App;
