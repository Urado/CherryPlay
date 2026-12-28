import { createInitialAimpBridgeState } from '../../src/shared/contracts/aimp';
import {
  startAimpOrganizerSession,
  teardownAimpOrganizerSession,
  type AimpOrganizerSessionActions,
} from '../../src/shared/utils/aimpOrganizerSession';

const createActions = (
  overrides: Partial<AimpOrganizerSessionActions> = {},
): jest.Mocked<AimpOrganizerSessionActions> => {
  const actions = {
    startSession: jest.fn(() => Promise.resolve()),
    setLiveStreamStarted: jest.fn((_started: boolean) => Promise.resolve()),
    endSession: jest.fn(() => Promise.resolve()),
    resetPlaybackState: jest.fn(() => Promise.resolve()),
    disconnect: jest.fn(() => Promise.resolve()),
    ...overrides,
  };
  return actions as unknown as jest.Mocked<AimpOrganizerSessionActions>;
};

const createReadyBridgeState = () => {
  const state = createInitialAimpBridgeState();
  state.sourceSelection = 'aimp';
  state.environment.eligible = true;
  state.environment.gatingReasons = [];
  state.connection.phase = 'connected';
  state.connection.appListening = true;
  state.connection.pluginConnected = true;
  state.pluginMetadata = {
    pluginName: 'CherryPlay AIMP Bridge',
    pluginVersion: '0.1.0',
    aimpVersion: '5.40.0',
    protocolVersion: state.protocolVersion,
    architecture: 'x64',
    platform: 'win32',
    instanceId: 'instance-1',
    connectedAt: '2026-03-13T10:00:00.000Z',
    lastHelloAt: '2026-03-13T10:00:00.000Z',
  };
  state.playlistSnapshot = {
    playlistId: 'playlist-1',
    playlistName: 'Main Playlist',
    revision: 1,
    trackCount: 1,
    activeTrackKey: 'track-1',
    receivedAt: '2026-03-13T10:00:01.000Z',
    sentAt: '2026-03-13T10:00:01.000Z',
    tracks: [
      {
        trackKey: 'track-1',
        identityStrategy: 'nativeTrackId',
        nativeTrackId: 'track-1',
        title: 'Track One',
        durationMs: 120000,
        order: 0,
        isActive: true,
      },
    ],
  };
  state.playbackSnapshot = {
    revision: 1,
    status: 'playing',
    currentTrackKey: 'track-1',
    positionMs: 1000,
    durationMs: 120000,
    isMuted: false,
    volumePercent: 80,
    receivedAt: '2026-03-13T10:00:01.000Z',
    sentAt: '2026-03-13T10:00:01.000Z',
  };
  return state;
};

describe('aimpOrganizerSession', () => {
  test('blocks organizer startup until the publish path is ready', async () => {
    const actions = createActions();

    await expect(
      startAimpOrganizerSession({
        bridgeState: createReadyBridgeState(),
        publishingBridgeReady: false,
        actions,
      }),
    ).rejects.toThrow('AIMP publishing path is not ready yet.');

    expect(actions.startSession).not.toHaveBeenCalled();
    expect(actions.setLiveStreamStarted).not.toHaveBeenCalled();
  });

  test('starts SignalR session before committing liveStreamStarted', async () => {
    const actions = createActions();

    await startAimpOrganizerSession({
      bridgeState: createReadyBridgeState(),
      publishingBridgeReady: true,
      actions,
    });

    expect(actions.startSession).toHaveBeenCalledTimes(1);
    expect(actions.setLiveStreamStarted).toHaveBeenCalledWith(true);
    expect(actions.startSession.mock.invocationCallOrder[0]).toBeLessThan(
      actions.setLiveStreamStarted.mock.invocationCallOrder[0],
    );
  });

  test('rolls back the organizer session if the bridge flag update fails', async () => {
    const actions = createActions({
      setLiveStreamStarted: jest.fn().mockRejectedValue(new Error('bridge failed')),
    });

    await expect(
      startAimpOrganizerSession({
        bridgeState: createReadyBridgeState(),
        publishingBridgeReady: true,
        actions,
      }),
    ).rejects.toThrow('bridge failed');

    expect(actions.startSession).toHaveBeenCalledTimes(1);
    expect(actions.endSession).toHaveBeenCalledTimes(1);
    expect(actions.resetPlaybackState).toHaveBeenCalledTimes(1);
    expect(actions.disconnect).not.toHaveBeenCalled();
  });

  test('tears down the organizer session before disconnecting SignalR', async () => {
    const actionOrder: string[] = [];
    const actions = createActions({
      endSession: jest.fn(() => {
        actionOrder.push('endSession');
        return Promise.resolve();
      }),
      resetPlaybackState: jest.fn(() => {
        actionOrder.push('resetPlaybackState');
        return Promise.resolve();
      }),
      disconnect: jest.fn(() => {
        actionOrder.push('disconnect');
        return Promise.resolve();
      }),
    });

    await teardownAimpOrganizerSession({
      actions,
      shouldEndSession: true,
      shouldResetPlaybackState: true,
      shouldDisconnect: true,
    });

    expect(actionOrder).toEqual(['endSession', 'resetPlaybackState', 'disconnect']);
  });
});
