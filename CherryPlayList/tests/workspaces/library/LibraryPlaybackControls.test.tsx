import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';

const startPlayback = jest.fn();
const pausePlayback = jest.fn();
let playing = false;
jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: 'track',
    playerStatus: playing ? 'playing' : 'paused',
    startPlayback,
    pausePlayback,
  }),
}));

beforeEach(() => {
  playing = false;
  jest.clearAllMocks();
  useLibraryStore.setState({
    ready: true,
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: ['MP3'],
        audioFilePath: '/track.mp3',
        tags: [],
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    refresh: jest.fn().mockResolvedValue(undefined),
  });
});

test('plays a track from the catalog row without selecting it', () => {
  const selectTrack = jest.fn();
  useLibraryStore.setState({ selectTrack });
  render(<LibraryView workspaceId="library" zoneId="catalog" />);
  const row = screen.getByRole('button', { name: /Track/ });
  fireEvent.click(within(row).getByRole('button', { name: 'Предпрослушать' }));
  expect(startPlayback).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'track', path: '/track.mp3' }),
  );
  expect(selectTrack).not.toHaveBeenCalled();
});

test('shows an icon control for pausing the selected track', () => {
  playing = true;
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  const pause = screen.getByRole('button', { name: 'Пауза' });
  expect(pause).toHaveAttribute('title', 'Пауза');
  expect(pause).not.toHaveTextContent('Пауза');
  fireEvent.click(pause);
  expect(pausePlayback).toHaveBeenCalled();
});
