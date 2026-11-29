/** @jest-environment node */

import { parseTempoAnalysis } from '../../electron/audio/tempoAnalyzer';

test('preserves ranked BPM and meter candidates from the analyzer', () => {
  const output = JSON.stringify({
    status: 'ok',
    primary: [
      { bpm: 120.15, meter: '4/4' },
      { bpm: 60, meter: '3/4' },
    ],
    reserves: [{ bpm: 180, meter: '6/8' }],
  });
  expect(parseTempoAnalysis(output)).toEqual([
    { bpm: 120.15, timeSignature: '4/4' },
    { bpm: 60, timeSignature: '3/4' },
    { bpm: 180, timeSignature: '6/8' },
  ]);
});

test('returns no candidates for indeterminate audio', () => {
  expect(parseTempoAnalysis('{"status":"indeterminate","primary":[],"reserves":[]}')).toEqual([]);
});

test('rejects malformed analyzer output instead of returning invalid values', () => {
  expect(() =>
    parseTempoAnalysis('{"status":"ok","primary":[{"bpm":0,"meter":"x"}],"reserves":[]}'),
  ).toThrow();
  expect(() => parseTempoAnalysis('not json')).toThrow();
});
