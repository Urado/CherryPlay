import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

test('restores saved tempo suggestions and offers them again after applying one', async () => {
  const saved = {
    tempoCandidates: [
      { bpm: 120, timeSignature: '4/4' },
      { bpm: 61, timeSignature: '3/4' },
    ],
  };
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
        ...saved,
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    workflowLocked: false,
    error: null,
    setBpm: jest.fn().mockResolvedValue(undefined),
    setTimeSignature: jest.fn().mockResolvedValue(undefined),
  });
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  fireEvent.click(screen.getByRole('button', { name: /120 BPM.*4\/4/ }));
  expect(await screen.findByRole('button', { name: 'Показать варианты BPM' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Показать варианты BPM' }));
  expect(screen.getByRole('button', { name: /120 BPM.*4\/4/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /61 BPM.*3\/4/ })).toBeInTheDocument();
});
