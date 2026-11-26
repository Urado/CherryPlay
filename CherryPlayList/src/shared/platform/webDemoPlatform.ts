import { type AimpBridgeState, type AimpSourceSelection } from '../contracts/aimp';
import { buildLegalDocumentUrl, resolveLegalWebBaseUrl } from '../utils/legalLinks';

import { DEMO_UNAVAILABLE_MESSAGE, demoUnavailableResponse } from './demoUnavailable';
import { createDemoAimpBridgeState } from './fixtures/demoAimpBridge';
import { getDemoConfigPath, getDemoServerUrl, setDemoServerUrl } from './fixtures/demoConfig';
import {
  handleDemoAnalyzeLoudness,
  handleDemoStatAudioFile,
} from './fixtures/demoLoudnessAnalyzer';
import {
  DEMO_MUSIC_ROOT,
  findDemoAudioFilesRecursive,
  listDemoDirectory,
  resolveDemoPathForFile,
  statDemoPath,
} from './fixtures/fileBrowserTree';
import type { DemoAimpPlaylistSize, IPCResponse, PlatformAPI } from './types';

const DEMO_DIALOG_FIXTURE_PATH = '/demo/exports/output.cherry';
const DEMO_OPEN_DIALOG_PATH = DEMO_MUSIC_ROOT;
const getDemoWebBaseUrl = (): string | null => {
  try {
    const configuredWebBaseUrlValue: unknown = import.meta.env.VITE_WEB_BASE_URL;
    const configuredWebBaseUrl =
      typeof configuredWebBaseUrlValue === 'string' ? configuredWebBaseUrlValue : '';
    const overrideValue =
      typeof process === 'undefined'
        ? undefined
        : (process.env as Record<string, unknown>).VITE_WEB_BASE_URL;
    const override = typeof overrideValue === 'string' ? overrideValue : undefined;
    return resolveLegalWebBaseUrl(configuredWebBaseUrl, override);
  } catch {
    return null;
  }
};

const createDemoAimpApi = (): PlatformAPI['aimp'] => {
  let playlistSize: DemoAimpPlaylistSize = 'small';
  let state = createDemoAimpBridgeState('cherryPlayPlayer');

  const response = (next: AimpBridgeState): IPCResponse<AimpBridgeState> => ({
    success: true,
    data: next,
  });

  return {
    getState: () => Promise.resolve(response(state)),
    setSourceSelection: (sourceSelection: AimpSourceSelection) => {
      state = createDemoAimpBridgeState(sourceSelection, state.liveStreamStarted, playlistSize);
      return Promise.resolve(response(state));
    },
    setDemoPlaylistSize: (size: DemoAimpPlaylistSize) => {
      playlistSize = size;
      state = createDemoAimpBridgeState(
        state.sourceSelection,
        state.liveStreamStarted,
        playlistSize,
      );
      return Promise.resolve(response(state));
    },
    setLiveStreamStarted: (liveStreamStarted: boolean) => {
      state = createDemoAimpBridgeState(state.sourceSelection, liveStreamStarted, playlistSize);
      return Promise.resolve(response(state));
    },
    onStateChanged: () => () => undefined,
    onLog: () => () => undefined,
  };
};

export class WebDemoPlatform implements PlatformAPI {
  readonly aimp = createDemoAimpApi();

  getPathForFile(file: File): string {
    return resolveDemoPathForFile(file);
  }

  invoke(channel: string, payload?: object): Promise<IPCResponse<unknown>> {
    switch (channel) {
      case 'fileBrowser:listDirectory': {
        const path =
          typeof payload === 'object' &&
          payload !== null &&
          'path' in payload &&
          typeof payload.path === 'string'
            ? (payload as { path: string }).path
            : DEMO_MUSIC_ROOT;
        return Promise.resolve({
          success: true,
          data: listDemoDirectory(path),
        });
      }

      case 'fileBrowser:statFile': {
        const path =
          typeof payload === 'object' &&
          payload !== null &&
          'path' in payload &&
          typeof payload.path === 'string'
            ? (payload as { path: string }).path
            : '';
        const stat = statDemoPath(path);
        if (!stat) {
          return Promise.resolve({
            success: false,
            error: `Path not found: ${path}`,
          });
        }
        return Promise.resolve({ success: true, data: stat });
      }

      case 'fileBrowser:findAudioFilesRecursive': {
        const path =
          typeof payload === 'object' &&
          payload !== null &&
          'path' in payload &&
          typeof payload.path === 'string'
            ? (payload as { path: string }).path
            : DEMO_MUSIC_ROOT;
        return Promise.resolve({
          success: true,
          data: findDemoAudioFilesRecursive(path),
        });
      }

      case 'audio:analyzeLoudness':
        return Promise.resolve(handleDemoAnalyzeLoudness(payload));

      case 'audio:statAudioFile':
        return Promise.resolve(handleDemoStatAudioFile(payload));

      case 'audio:getDuration':
      case 'audio:getFileUrl':
        return Promise.resolve(demoUnavailableResponse());

      case 'project:save':
      case 'project:savePortableAs':
        return Promise.resolve(demoUnavailableResponse());

      case 'project:load':
        return Promise.resolve({
          success: true,
          data: null,
        });

      case 'export:execute':
      case 'export:copyFile':
      case 'export:aimp':
      case 'export:copyTracksToFolder':
        return Promise.resolve({ success: true });

      case 'plugins:list':
        return Promise.resolve({ success: true, data: [] });

      case 'dialog:showOpenDialog':
        return Promise.resolve({
          success: true,
          data: DEMO_OPEN_DIALOG_PATH,
        });

      case 'dialog:showSaveDialog':
      case 'dialog:showOpenFileDialog':
        return Promise.resolve({
          success: true,
          data: DEMO_DIALOG_FIXTURE_PATH,
        });

      case 'dialog:showOpenFilesDialog':
        return Promise.resolve({
          success: true,
          data: [DEMO_DIALOG_FIXTURE_PATH],
        });

      case 'dialog:showOpenFoldersDialog':
        return Promise.resolve({
          success: true,
          data: [DEMO_OPEN_DIALOG_PATH],
        });

      case 'system:getPath': {
        const name =
          typeof payload === 'object' &&
          payload !== null &&
          'name' in payload &&
          typeof payload.name === 'string'
            ? (payload as { name: string }).name
            : 'home';
        if (name === 'music') {
          return Promise.resolve({ success: true, data: DEMO_MUSIC_ROOT });
        }
        if (name === 'home') {
          return Promise.resolve({ success: true, data: '/demo' });
        }
        return Promise.resolve({ success: true, data: `/demo/${name}` });
      }

      case 'system:openPath':
        return Promise.resolve({ success: true });

      case 'system:openExternal': {
        const url =
          typeof payload === 'object' &&
          payload !== null &&
          'url' in payload &&
          typeof payload.url === 'string'
            ? (payload as { url: string }).url
            : undefined;
        if (url && /^https?:\/\//i.test(url)) {
          window.open(url, '_blank', 'noopener,noreferrer');
          return Promise.resolve({ success: true });
        }
        return Promise.resolve({ success: false, error: 'Invalid external URL' });
      }

      case 'legal:openDocument': {
        const document = payload && 'document' in payload ? payload.document : undefined;
        if (document !== 'privacy' && document !== 'legal') {
          return Promise.resolve({ success: false, error: 'Invalid legal document' });
        }
        const webBaseUrl = getDemoWebBaseUrl();
        if (!webBaseUrl) {
          return Promise.resolve({ success: false, error: 'Web base URL is not configured' });
        }

        const url = buildLegalDocumentUrl(webBaseUrl, document);
        window.open(url, '_blank', 'noopener,noreferrer');
        return Promise.resolve({ success: true });
      }

      case 'config:getServerUrl':
        return Promise.resolve({ success: true, data: getDemoServerUrl() });

      case 'config:getWebBaseUrl': {
        const webBaseUrl = getDemoWebBaseUrl();
        return Promise.resolve(
          webBaseUrl
            ? { success: true, data: webBaseUrl }
            : { success: false, error: 'Web base URL is not configured' },
        );
      }

      case 'config:setServerUrl': {
        const serverUrl =
          typeof payload === 'object' &&
          payload !== null &&
          'serverUrl' in payload &&
          typeof payload.serverUrl === 'string'
            ? (payload as { serverUrl: string }).serverUrl
            : getDemoServerUrl();
        setDemoServerUrl(serverUrl);
        return Promise.resolve({ success: true, data: serverUrl });
      }

      case 'config:getConfigPath':
        return Promise.resolve({ success: true, data: getDemoConfigPath() });

      case 'config:getConfig':
        return Promise.resolve({
          success: true,
          data: { serverUrl: getDemoServerUrl() },
        });

      case 'auth:openExternal': {
        const url =
          typeof payload === 'object' &&
          payload !== null &&
          'url' in payload &&
          typeof payload.url === 'string'
            ? (payload as { url: string }).url
            : undefined;
        if (url && typeof window !== 'undefined') {
          window.open(url, '_blank');
        }
        return Promise.resolve({ success: true });
      }

      case 'auth:registerCallback':
        return Promise.resolve({
          success: false,
          error: DEMO_UNAVAILABLE_MESSAGE,
        });

      case 'auth:cancelCallback':
        return Promise.resolve({ success: true });

      case 'auth:deliverCallbackUrl':
        return Promise.resolve({
          success: false,
          error: DEMO_UNAVAILABLE_MESSAGE,
        });

      default:
        return demoUnavailableResponse();
    }
  }

  on(): () => void {
    return () => undefined;
  }
}
