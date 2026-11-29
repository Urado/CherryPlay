import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

test('rounds detected BPM to whole numbers for display and when applying a candidate', async () => {
  const setBpm = jest.fn().mockResolvedValue(undefined);
  useLibraryStore.setState({
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: ['WAV'],
        audioFilePath: '/track.wav',
        tags: [],
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    workflowLocked: false,
    error: null,
    analyzeTempo: jest.fn().mockResolvedValue([
      { bpm: 120.49, timeSignature: '4/4' },
      { bpm: 120.5, timeSignature: '3/4' },
    ]),
    setBpm,
    setTimeSignature: jest.fn().mockResolvedValue(undefined),
  });
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  fireEvent.click(screen.getByRole('button', { name: 'Определить BPM и размер' }));
  expect(await screen.findByRole('button', { name: /120 BPM.*4\/4/ })).toBeInTheDocument();
  const roundedUp = screen.getByRole('button', { name: /121 BPM.*3\/4/ });
  fireEvent.click(roundedUp);
  await waitFor(() => expect(setBpm).toHaveBeenCalledWith('track', 121));
});
