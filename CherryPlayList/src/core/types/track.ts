import { LOUDNESS_ALGORITHM_VERSION } from '../../shared/contracts/loudness';

export { LOUDNESS_ALGORITHM_VERSION } from '../../shared/contracts/loudness';

export type TrackLoudnessStatus = 'ok' | 'pending' | 'error';

export interface TrackLoudness {
  status: TrackLoudnessStatus;
  integratedLufs?: number;
  lraLowLufs?: number;
  lraLu?: number;
  truePeakDb?: number;
  trackGainDb?: number;
  manualGainDb?: number;
  manualCompressionStrength?: number;
  fileMtime?: number;
  algorithmVersion?: typeof LOUDNESS_ALGORITHM_VERSION;
  errorMessage?: string;
}

export interface Track {
  id: string;
  path: string;
  name: string;
  duration?: number;
  isMissing?: boolean;
  loudness?: TrackLoudness;
}
