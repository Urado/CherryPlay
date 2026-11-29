export interface AudioDevice {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
}

export const isSinkIdSupported = (): boolean => {
  return typeof HTMLAudioElement !== 'undefined' && 'setSinkId' in HTMLAudioElement.prototype;
};

export const getAudioOutputDevices = async (): Promise<AudioDevice[]> => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return [];
  }

  try {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      void 0;
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    const audioOutputDevices = devices
      .filter((device) => device.kind === 'audiooutput')
      .map((device) => ({
        deviceId: device.deviceId,
        label: device.label || `Устройство ${device.deviceId.substring(0, 8)}`,
        kind: device.kind,
      }));

    return audioOutputDevices;
  } catch (error) {
    console.error('Failed to enumerate audio devices', error);
    return [];
  }
};

export const getDefaultDeviceId = (): string => {
  return 'default';
};

export const setAudioSinkId = async (
  audioElement: HTMLAudioElement,
  deviceId: string | null,
): Promise<void> => {
  if (!isSinkIdSupported()) {
    return;
  }

  const targetDeviceId = deviceId || getDefaultDeviceId();

  await (audioElement as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(
    targetDeviceId,
  );
};
