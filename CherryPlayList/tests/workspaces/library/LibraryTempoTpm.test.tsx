import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

test('shows TPM with detected candidates and saves it when applying a candidate', async () => {
  const candidate = { bpm: 120, timeSignature: '4/4', tpm: 31 };
  const setTpm = jest.fn().mockResolvedValue(undefined);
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
    analyzeTempo: jest.fn().mockResolvedValue([candidate]),
    setBpm: jest.fn().mockResolvedValue(undefined),
    setTimeSignature: jest.fn().mockResolvedValue(undefined),
    setTpm,
  } as never);
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  fireEvent.click(screen.getByRole('button', { name: 'Определить BPM и размер' }));
  const option = await screen.findByRole('button', { name: /120 BPM.*4\/4.*31 TPM/ });
  fireEvent.click(option);

  await waitFor(() => expect(setTpm).toHaveBeenCalledWith('track', 31));
});
