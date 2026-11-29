/** @jest-environment node */

import { parseTempoAnalysis } from '../../electron/audio/tempoAnalyzer';

test('derives integer TPM from bar_seconds for analyzer candidates', () => {
  const output = JSON.stringify({
    status: 'ok',
    primary: [{ bpm: 120.4, meter: '4/4', bar_seconds: 1.92 }],
    reserves: [{ bpm: 90, meter: '3/4', bar_seconds: 2.01 }],
  });

  expect(parseTempoAnalysis(output)).toEqual([
    { bpm: 120.4, timeSignature: '4/4', tpm: 31 },
    { bpm: 90, timeSignature: '3/4', tpm: 30 },
  ]);
});

test('keeps legacy analyzer responses without bar_seconds and does not invent TPM', () => {
  const output = JSON.stringify({
    status: 'ok',
    primary: [{ bpm: 120, meter: '4/4' }],
    reserves: [],
  });

  expect(parseTempoAnalysis(output)).toEqual([{ bpm: 120, timeSignature: '4/4' }]);
});

test('ignores invalid bar_seconds without rejecting otherwise valid candidates', () => {
  const output = JSON.stringify({
    status: 'ok',
    primary: [
      { bpm: 120, meter: '4/4', bar_seconds: 0 },
      { bpm: 90, meter: '3/4', bar_seconds: -1 },
    ],
    reserves: [],
  });

  expect(parseTempoAnalysis(output)).toEqual([
    { bpm: 120, timeSignature: '4/4' },
    { bpm: 90, timeSignature: '3/4' },
  ]);
});
