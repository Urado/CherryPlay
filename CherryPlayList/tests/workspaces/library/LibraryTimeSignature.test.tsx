import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

test('shows and changes the musical time signature of the selected track', () => {
  const setTimeSignature = jest.fn().mockResolvedValue(undefined);
  const state = {
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: [],
        tags: [],
        timeSignature: '3/4',
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    setTimeSignature,
  };
  useLibraryStore.setState(state);
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  const select = screen.getByLabelText('Размер');
  expect(select).toHaveValue('3/4');
  fireEvent.change(select, { target: { value: '6/8' } });
  expect(setTimeSignature).toHaveBeenCalledWith('track', '6/8');
});
