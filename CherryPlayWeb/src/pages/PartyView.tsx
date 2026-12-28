import type { PlaybackState, PartyThemeId } from '@cherryplay/components';
import {
  PartyDisplay,
  PartyDisplayData,
  mergePartyViewerStatus,
  usePartyThemeVars,
} from '@cherryplay/components';
import React, { useEffect, useRef, useMemo, useCallback, useState } from 'react';

import { DanceBookPanel, DanceBookTrackAccessory } from '../components/DanceBookPanel';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { SiteFooter } from '../components/SiteFooter';
import { ROUTES } from '../constants/routes';
import { useAppConfig } from '../contexts/AppConfigContext';
import { usePartyState } from '../hooks/usePartyState';
import { useSignalR } from '../hooks/useSignalR';
import { signalRService } from '../services/signalRService';
import type { PartyDisplayStatusId, PlaybackStateDto, PlayerItemDto } from '../types/api';
import { devLog, devWarn } from '../utils/logger';
import {
  applyOrganizerConnectionStatusChanged,
  resolveShowPlayerByStatus,
} from '../utils/partyViewReconnect';
import { playbackStateFromDto } from '../utils/playbackState';
import { playlistDataFromDto } from '../utils/playlistDataFromDto';
import { resolveCurrentTrackIdFromPlaylist } from '../utils/trackKey';

import { PartyViewBackLink } from './PartyViewBackLink';
import './PartyView.css';

const SESSION_END_GRACE_MS = 1500;

const findTrackDuration = (items: PlayerItemDto[], id: string): number | null => {
  for (const item of items) {
    if (item.id === id && item.type === 'track') {
      return item.duration || null;
    }
    if (item.type === 'group' && item.items) {
      const duration = findTrackDuration(item.items, id);
      if (duration !== null) return duration;
    }
  }
  return null;
};

interface PartyViewProps {
  shortCode?: string;
  isDemo?: boolean;
}

export const PartyView: React.FC<PartyViewProps> = ({ shortCode, isDemo = false }) => {
  const { partyInfoPageEnabled } = useAppConfig();
  const partyState = usePartyState({ shortCode, isDemo });
  const {
    playlist,
    loading,
    error,
    partyName,
    partyTitle,
    partySubtitle,
    partyId,
    themeId,
    customizationSettings,
    playbackState,
    isSessionActive,
    partyDisplayStatus,
    apiReachable,
    loadPlaylist,
    setPlaylist,
    setPlaybackState,
    setIsSessionActive,
    setPartyDisplayStatus,
    setApiReachable,
    setError,
  } = partyState;

  useEffect(() => {
    const displayTitle = partyTitle?.trim() || partyName?.trim();

    if (displayTitle) {
      document.title = displayTitle;
    } else if (isDemo) {
      document.title = 'Демо плейлист';
    }
  }, [isDemo, partyName, partyTitle]);

  const playbackStateRef = useRef<PlaybackState | null>(null);
  const playlistRef = useRef(playlist);
  const disconnectFreezeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionEndGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDisconnectFreezeActive, setIsDisconnectFreezeActive] = useState(false);

  const clearSessionTimers = useCallback(() => {
    if (disconnectFreezeTimerRef.current !== null) {
      clearTimeout(disconnectFreezeTimerRef.current);
      disconnectFreezeTimerRef.current = null;
    }
    if (sessionEndGraceTimerRef.current !== null) {
      clearTimeout(sessionEndGraceTimerRef.current);
      sessionEndGraceTimerRef.current = null;
    }
    setIsDisconnectFreezeActive(false);
  }, []);

  useEffect(() => {
    return () => {
      clearSessionTimers();
    };
  }, [clearSessionTimers]);

  useEffect(() => {
    playbackStateRef.current = playbackState;
  }, [playbackState]);

  useEffect(() => {
    playlistRef.current = playlist;
  }, [playlist]);

  const requestFullState = useCallback(async () => {
    if (!shortCode) {
      devLog('[PartyView] requestFullState skipped - no shortCode');
      return;
    }

    if (!signalRService.isServiceConnected()) {
      devWarn('[PartyView] requestFullState skipped - SignalR not connected');
      return;
    }

    clearSessionTimers();

    try {
      devLog('[PartyView] Requesting full state for shortCode:', shortCode);
      const state = await signalRService.requestFullState(shortCode);

      if (state) {
        if (state.playbackState) {
          const merged = playbackStateFromDto(state.playbackState, playbackStateRef.current);
          setPlaybackState(merged);
          if (import.meta.env.DEV) {
            console.log('[PartyView] Applied full state playback:', {
              currentTrackId: merged.currentTrackId,
              status: merged.status,
              position: merged.position,
              duration: merged.duration,
            });
          }
        }
        if (state.playlist) {
          const playlistData = playlistDataFromDto(state.playlist);
          setPlaylist(playlistData);
          playlistRef.current = playlistData;
        }
        setIsSessionActive(state.isSessionActive);
        setPartyDisplayStatus(state.partyDisplayStatus);
      }
    } catch (err) {
      console.error(
        '[PartyView] Failed to request full state:',
        err instanceof Error ? err.message : err,
      );
    }
  }, [
    shortCode,
    clearSessionTimers,
    setPlaybackState,
    setPlaylist,
    setIsSessionActive,
    setPartyDisplayStatus,
  ]);

  const signalR = useSignalR({
    shortCode,
    autoConnect: false,
    onSessionStarted: useCallback(
      (_partyId: string) => {
        clearSessionTimers();
        setIsSessionActive(true);
        void requestFullState();
      },
      [clearSessionTimers, setIsSessionActive, requestFullState],
    ),
    onSessionEnded: useCallback(
      (_partyId: string) => {
        clearSessionTimers();
        setIsDisconnectFreezeActive(false);
        setPartyDisplayStatus('starting_soon');
        sessionEndGraceTimerRef.current = setTimeout(() => {
          sessionEndGraceTimerRef.current = null;
          setPlaybackState(null);
          setIsSessionActive(false);
        }, SESSION_END_GRACE_MS);
      },
      [clearSessionTimers, setIsSessionActive, setPlaybackState, setPartyDisplayStatus],
    ),
    onPlaybackPositionUpdated: useCallback(
      (_partyId: string, trackId: string, position: number) => {
        const trackDuration = playlistRef.current
          ? findTrackDuration(playlistRef.current.items, trackId)
          : null;

        if (playbackStateRef.current) {
          setPlaybackState({
            ...playbackStateRef.current,
            currentTrackId: trackId,
            position,
            duration: trackDuration !== null ? trackDuration : playbackStateRef.current.duration,
            lastUpdatedAt: new Date().toISOString(),
          });
        } else {
          setPlaybackState({
            currentTrackId: trackId,
            status: 'playing',
            position,
            duration: trackDuration || 0,
            volume: 0.8,
            mode: 'session',
            playedTrackIds: [],
            disabledTrackIds: [],
            disabledGroupIds: [],
            lastUpdatedAt: new Date().toISOString(),
          });
        }
        if (import.meta.env.DEV) {
          console.log('[PartyView] Applied OnPlaybackPositionUpdated:', {
            trackId,
            position,
          });
        }
      },
      [setPlaybackState],
    ),
    onFullStateUpdated: useCallback(
      (_partyId: string, state: PlaybackStateDto) => {
        clearSessionTimers();
        if (state.mode !== 'session') {
          setIsSessionActive(false);
          setPlaybackState(null);
          return;
        }

        const merged = playbackStateFromDto(state, playbackStateRef.current);
        setIsSessionActive(true);

        if (
          (!merged.duration || merged.duration === 0) &&
          merged.currentTrackId &&
          playlistRef.current
        ) {
          const trackDuration = findTrackDuration(playlistRef.current.items, merged.currentTrackId);
          if (trackDuration !== null && trackDuration > 0) {
            setPlaybackState({ ...merged, duration: trackDuration });
          } else {
            setPlaybackState(merged);
          }
        } else {
          setPlaybackState(merged);
        }
        if (import.meta.env.DEV) {
          console.log('[PartyView] Applied OnFullStateUpdated:', {
            currentTrackId: merged.currentTrackId,
            status: merged.status,
          });
        }
      },
      [clearSessionTimers, setPlaybackState, setIsSessionActive],
    ),
    onStateChanged: useCallback(
      (_partyId: string) => {
        void requestFullState();
      },
      [requestFullState],
    ),
    onPlaylistChanged: useCallback(
      (_partyId: string) => {
        loadPlaylist({ silent: true }).catch((err) => {
          console.error(
            '[PartyView] Failed to reload playlist:',
            err instanceof Error ? err.message : err,
          );
        });
      },
      [loadPlaylist],
    ),
    onConnectionStatusChanged: useCallback(
      (_partyId: string, isOnline: boolean) => {
        devLog('[PartyView] Connection status changed:', _partyId, isOnline);
        applyOrganizerConnectionStatusChanged({
          isOnline,
          clearSessionTimers,
          setIsSessionActive,
          setIsDisconnectFreezeActive,
          setPlaybackState: (state) => setPlaybackState(state),
          clearOfflineTimers: () => {
            if (sessionEndGraceTimerRef.current !== null) {
              clearTimeout(sessionEndGraceTimerRef.current);
              sessionEndGraceTimerRef.current = null;
            }
            if (disconnectFreezeTimerRef.current !== null) {
              clearTimeout(disconnectFreezeTimerRef.current);
              disconnectFreezeTimerRef.current = null;
            }
          },
          scheduleDisconnectFreeze: (fn, ms) => {
            disconnectFreezeTimerRef.current = setTimeout(() => {
              disconnectFreezeTimerRef.current = null;
              fn();
            }, ms);
          },
          onOrganizerOnline: () => {
            void requestFullState();
          },
        });
      },
      [clearSessionTimers, setIsSessionActive, setPlaybackState, requestFullState],
    ),
    onPartyDisplayStatusChanged: useCallback(
      (_partyId: string, status: PartyDisplayStatusId) => {
        setPartyDisplayStatus(status);
      },
      [setPartyDisplayStatus],
    ),
    onError: useCallback(
      (error: string) => {
        setError(`Ошибка подключения: ${error}`);
        setApiReachable(false);
      },
      [setError, setApiReachable],
    ),
  });

  useEffect(() => {
    if (isDemo || !shortCode) {
      return;
    }

    const handlePlaybackStateReset = () => {
      clearSessionTimers();
      setIsDisconnectFreezeActive(false);
      setPlaybackState(null);
      setIsSessionActive(false);
      setPartyDisplayStatus('starting_soon');
    };

    signalRService.onPlaybackStateReset(handlePlaybackStateReset);
    return () => {
      signalRService.off('PlaybackStateReset');
    };
  }, [
    isDemo,
    shortCode,
    clearSessionTimers,
    setPlaybackState,
    setIsSessionActive,
    setPartyDisplayStatus,
  ]);

  const connectingRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const hasAttemptedConnectionRef = useRef(false);
  const prevConnectionStatusRef = useRef(signalR.connectionStatus);

  useEffect(() => {
    if (isDemo || !shortCode) return;
    const prev = prevConnectionStatusRef.current;
    prevConnectionStatusRef.current = signalR.connectionStatus;
    const becameConnected =
      signalR.connectionStatus === 'connected' &&
      (prev === 'connecting' || prev === 'disconnected');
    if (becameConnected) {
      void requestFullState();
    }
  }, [signalR.connectionStatus, shortCode, isDemo, requestFullState]);

  const RECONNECT_INTERVAL_MS = 30_000;
  useEffect(() => {
    if (isDemo || !shortCode || signalR.connectionStatus !== 'disconnected') {
      return;
    }
    const id = setInterval(() => {
      if (signalR.connectionStatus !== 'disconnected') return;
      signalR.connect().catch((err) => {
        console.warn(
          '[PartyView] Periodic reconnect attempt failed:',
          err instanceof Error ? err.message : err,
        );
      });
    }, RECONNECT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [isDemo, shortCode, signalR.connectionStatus, signalR.connect, signalR]);

  useEffect(() => {
    if (isDemo || !shortCode || loading) {
      return;
    }

    if (signalR.isConnected) {
      if (!hasConnectedRef.current) {
        hasConnectedRef.current = true;
        void requestFullState();
      }
      return;
    }

    if (hasAttemptedConnectionRef.current) {
      return;
    }

    if (connectingRef.current) {
      return;
    }

    connectingRef.current = true;
    hasAttemptedConnectionRef.current = true;

    signalR
      .connect()
      .then(() => {
        hasConnectedRef.current = true;
        void requestFullState();
        connectingRef.current = false;
      })
      .catch((err) => {
        console.error(
          '[PartyView] Failed to connect to SignalR:',
          err instanceof Error ? err.message : err,
        );
        setError('Ошибка подключения к трансляции');
        connectingRef.current = false;
      });

    return () => {
      connectingRef.current = false;
    };
  }, [shortCode, isDemo, loading, requestFullState, setError, signalR]);

  const viewerStatus = useMemo(
    () =>
      mergePartyViewerStatus({
        serverStatus: partyDisplayStatus,
        connectionStatus: isDemo ? 'connected' : signalR.connectionStatus,
        apiReachable,
        playlist: playlist ?? undefined,
        playbackState,
      }),
    [partyDisplayStatus, signalR.connectionStatus, apiReachable, isDemo, playlist, playbackState],
  );

  const showPlayerByStatus = resolveShowPlayerByStatus({
    viewerStatusId: viewerStatus.id,
    isDisconnectFreezeActive,
    playbackState,
  });

  const displayData: PartyDisplayData<PartyThemeId> = useMemo(() => {
    const pl = playlist || { items: [], totalDuration: 0, totalTracks: 0 };
    const ps = playbackState || null;
    const resolvedCurrentTrackId =
      ps?.currentTrackId && pl.items.length > 0
        ? resolveCurrentTrackIdFromPlaylist(pl.items, ps.currentTrackId)
        : (ps?.currentTrackId ?? null);
    const playbackStateForDisplay =
      ps && resolvedCurrentTrackId !== null
        ? { ...ps, currentTrackId: resolvedCurrentTrackId }
        : ps;

    return {
      partyId: partyId || (isDemo ? 'demo' : 'unknown'),
      partyName: partyTitle || partyName || (isDemo ? 'Демо плейлист' : 'Плейлист вечеринки'),
      subtitle: partySubtitle ?? undefined,
      themeId,
      customizationSettings,
      playlist: pl,
      playbackState: playbackStateForDisplay,
      showPlayer: !isDemo && !!shortCode && showPlayerByStatus,
      isSessionActive,
      viewerStatus,
    };
  }, [
    partyId,
    partyTitle,
    partyName,
    partySubtitle,
    themeId,
    customizationSettings,
    playlist,
    playbackState,
    isSessionActive,
    viewerStatus,
    isDemo,
    shortCode,
    showPlayerByStatus,
  ]);

  const themeVars = usePartyThemeVars(themeId, customizationSettings);

  const handleRetry = () => {
    void loadPlaylist();
  };

  if (loading) {
    return (
      <div className="party-view" data-theme={themeId} style={themeVars}>
        <LoadingSpinner message="Загрузка плейлиста..." />
      </div>
    );
  }

  if (error && !playlist) {
    return (
      <div className="party-view" data-theme={themeId} style={themeVars}>
        <ErrorMessage message={error} onRetry={handleRetry} />
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="party-view" data-theme={themeId} style={themeVars}>
        <ErrorMessage message="Плейлист не найден" onRetry={handleRetry} />
      </div>
    );
  }

  return (
    <div className="party-view" data-theme={themeId} style={themeVars}>
      <div className="party-view-container">
        <div className="party-view-header">
          <div className="party-view-header-controls">
            {!isDemo && <PartyViewBackLink to={ROUTES.HOME} />}
            {!isDemo && shortCode && (
              <a
                href={ROUTES.PARTY_QR(shortCode)}
                className="party-view-info-btn"
                title="QR-код вечеринки"
              >
                QR-код
              </a>
            )}
            {!isDemo && shortCode && partyInfoPageEnabled && (
              <a
                href={ROUTES.PARTY_INFO(shortCode)}
                className="party-view-info-btn"
                title="Информация о вечеринке"
              >
                Информация
              </a>
            )}
          </div>
          {isDemo && <div className="party-view-demo-badge">Демо режим</div>}
        </div>
        <div className="party-view-content">
          {error && (
            <div className="party-view-load-warning" role="status">
              {error}
            </div>
          )}
          <PartyDisplay
            data={displayData}
            renderTrackAccessory={(item, isCancelled) => (
              <DanceBookTrackAccessory
                partyId={partyId}
                themeId={themeId}
                item={item}
                isCancelled={isCancelled}
              />
            )}
            renderPlaylistEnd={
              <DanceBookPanel
                partyId={partyId}
                themeId={themeId}
                items={playlist.items}
                playbackState={playbackState}
                isSnapshotCurrent={!loading && !error}
              />
            }
          />
        </div>
      </div>
      <SiteFooter />
    </div>
  );
};
