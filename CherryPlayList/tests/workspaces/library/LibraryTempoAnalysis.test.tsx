import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

const tracks = [
  {
    id: 'track-one',
    title: 'Track one',
    artist: '',
    audioFileFormats: ['MP3'],
    audioFilePath: '/track-one.mp3',
    tags: [],
  },
  {
    id: 'track-two',
    title: 'Track two',
    artist: '',
    audioFileFormats: ['MP3'],
    audioFilePath: '/track-two.mp3',
    tags: [],
  },
];

beforeEach(() => {
  useLibraryStore.setState({
    selectedTrackId: 'track-one',
    tracks,
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    workflowLocked: false,
    analyzeTempo: jest.fn().mockResolvedValue([
      { bpm: 126, timeSignature: '4/4' },
      { bpm: 63, timeSignature: '2/4' },
    ]),
    setBpm: jest.fn().mockResolvedValue(undefined),
    setTimeSignature: jest.fn().mockResolvedValue(undefined),
    selectTrack: (selectedTrackId: string) => useLibraryStore.setState({ selectedTrackId }),
  });
});

test('offers analysis candidates and saves only the candidate explicitly selected', async () => {
  const candidates = [
    { bpm: 126, timeSignature: '4/4' },
    { bpm: 63, timeSignature: '2/4' },
    { bpm: 126, timeSignature: '2/4' },
    { bpm: 84, timeSignature: '3/4' },
    { bpm: 126, timeSignature: '6/8' },
  ];
  const analyzeTempo = jest.fn().mockResolvedValue(candidates);
  const setBpm = jest.fn().mockResolvedValue(undefined);
  const setTimeSignature = jest.fn().mockResolvedValue(undefined);
  useLibraryStore.setState({ analyzeTempo, setBpm, setTimeSignature });
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  fireEvent.click(screen.getByRole('button', { name: 'Определить BPM и размер' }));
  const candidatesGroup = within(await screen.findByRole('group', { name: 'Варианты BPM' }));
  const candidateButtons = await candidatesGroup.findAllByRole('button');
  expect(candidateButtons).toHaveLength(5);
  const primaryCandidate = candidateButtons[0];
  if (!primaryCandidate) throw new Error('Primary tempo candidate was not rendered');
  expect(primaryCandidate).toHaveTextContent('Основной · 126 BPM · 4/4');
  expect(primaryCandidate).toHaveClass('cp-button--primary');
  expect(
    candidateButtons.slice(1).every((button) => button.classList.contains('cp-button--secondary')),
  ).toBe(true);
  expect(setBpm).not.toHaveBeenCalled();
  expect(setTimeSignature).not.toHaveBeenCalled();

  fireEvent.click(primaryCandidate);
  await waitFor(() => expect(candidatesGroup.queryAllByRole('button')).toHaveLength(0));

  expect(setBpm).toHaveBeenCalledWith('track-one', 126);
  expect(setTimeSignature).toHaveBeenCalledWith('track-one', '4/4');
});

test('discards analysis results when the selected track changes before analysis completes', async () => {
  let resolveAnalysis: ((value: Array<{ bpm: number; timeSignature: string }>) => void) | undefined;
  const analyzeTempo = jest.fn(
    () =>
      new Promise<Array<{ bpm: number; timeSignature: string }>>((resolve) => {
        resolveAnalysis = resolve;
      }),
  );
  useLibraryStore.setState({ analyzeTempo });
  const { rerender } = render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  fireEvent.click(screen.getByRole('button', { name: 'Определить BPM и размер' }));
  act(() => useLibraryStore.setState({ selectedTrackId: 'track-two' }));
  rerender(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  await act(async () => {
    resolveAnalysis?.([{ bpm: 126, timeSignature: '4/4' }]);
    await Promise.resolve();
  });

  expect(screen.queryByRole('button', { name: /126 BPM.*4\/4/i })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Track two' })).toBeInTheDocument();
});

test('shows analysis errors in the selected track details', async () => {
  useLibraryStore.setState({
    analyzeTempo: jest.fn().mockRejectedValue(new Error('Audio decode failed')),
  });
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  fireEvent.click(screen.getByRole('button', { name: 'Определить BPM и размер' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Audio decode failed');
});
