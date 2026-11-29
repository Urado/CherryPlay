import { applyPlaybackOutputDeviceWithFallback } from '../../../src/shared/audio/playback/applyPlaybackOutputDeviceWithFallback';
import { createDefaultPlatformAudioAdapter } from '../../../src/shared/audio/playback/createDefaultPlatformAudioAdapter';
import { WebAudioPlaybackEngine } from '../../../src/shared/audio/playback/WebAudioPlaybackEngine';

jest.mock('../../../src/shared/services/ipcService', () => ({ ipcService: {} }));

const missingDevice = () => new DOMException('The device is not found', 'NotFoundError');

class FakeNode {
  gain = { value: 1 };
  frequency = { value: 0 };
  Q = { value: 0 };
  threshold = { value: 0 };
  ratio = { value: 0 };
  knee = { value: 0 };
  attack = { value: 0 };
  release = { value: 0 };
  type = '';
  connect = jest.fn();
  disconnect = jest.fn();
}

class FakeAudioContext {
  static setSinkId = jest.fn<Promise<void>, [string]>();
  destination = {};
  state = 'running';
  createMediaElementSource = () => new FakeNode();
  createGain = () => new FakeNode();
  createBiquadFilter = () => new FakeNode();
  createDynamicsCompressor = () => new FakeNode();
  setSinkId = FakeAudioContext.setSinkId;
  close = () => Promise.resolve();
}

describe('unavailable audio output', () => {
  const originalAudioContext = global.AudioContext;
  const originalSinkId = Object.getOwnPropertyDescriptor(HTMLAudioElement.prototype, 'setSinkId');

  beforeEach(() => {
    global.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
    FakeAudioContext.setSinkId.mockReset();
    FakeAudioContext.setSinkId.mockResolvedValue(undefined);
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.AudioContext = originalAudioContext;
    if (originalSinkId) {
      Object.defineProperty(HTMLAudioElement.prototype, 'setSinkId', originalSinkId);
    } else {
      Reflect.deleteProperty(HTMLAudioElement.prototype, 'setSinkId');
    }
    jest.restoreAllMocks();
  });

  it('clears the saved selection when a device is already unavailable', async () => {
    const setSinkId = jest.fn((id: string) =>
      id === 'missing' ? Promise.reject(missingDevice()) : Promise.resolve(),
    );
    Object.defineProperty(HTMLAudioElement.prototype, 'setSinkId', {
      configurable: true,
      value: setSinkId,
    });
    const engine = new WebAudioPlaybackEngine({
      id: 'main',
      adapter: createDefaultPlatformAudioAdapter(),
    });
    const onDeviceNotFound = jest.fn();

    await applyPlaybackOutputDeviceWithFallback(engine, {
      deviceId: 'missing',
      onDeviceNotFound,
      logContext: 'test',
    });

    expect(onDeviceNotFound).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().outputDeviceId).toBeNull();
    expect(setSinkId).toHaveBeenLastCalledWith('default');
    engine.dispose();
  });

  it('falls back and reports the change if the device disappears before playback', async () => {
    Object.defineProperty(HTMLAudioElement.prototype, 'setSinkId', {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    const engine = new WebAudioPlaybackEngine({
      id: 'main',
      adapter: createDefaultPlatformAudioAdapter(),
    });
    const changes: (string | null)[] = [];
    engine.subscribe('outputDeviceChanged', (id) => changes.push(id));
    await engine.setOutputDevice('missing');
    await engine.load({ kind: 'url', url: 'https://example.com/song.mp3' });
    FakeAudioContext.setSinkId.mockImplementation((id) =>
      id === 'missing' ? Promise.reject(missingDevice()) : Promise.resolve(),
    );

    await engine.play();

    expect(FakeAudioContext.setSinkId).toHaveBeenLastCalledWith('default');
    expect(engine.getSnapshot().outputDeviceId).toBeNull();
    expect(changes).toEqual(['missing', null]);
    expect(engine.getSnapshot().status).toBe('playing');
    engine.dispose();
  });
});
