import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

beforeEach(() => {
  useLibraryStore.setState({
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: ['MP3'],
        audioFilePath: '/track.mp3',
        tags: ['Jazz'],
        bpm: 100,
        timeSignature: '4/4',
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: ['Jazz'],
    tagTypesByName: { Jazz: 'general' },
    groupTagsByGroupId: {},
    setBpm: jest.fn().mockResolvedValue(undefined),
  });
});

test('shows the track tags and its audio file in the details panel', () => {
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  expect(screen.getByRole('button', { name: 'Снять тег «Jazz» с трека' })).toBeInTheDocument();
  expect(screen.getByText('Аудиофайлы')).toBeInTheDocument();
  expect(screen.getByText('MP3')).toBeInTheDocument();
});

test('offers a tapped BPM for confirmation before saving it', () => {
  const clock = jest.spyOn(performance, 'now');
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  clock.mockReturnValue(1000);
  fireEvent.click(screen.getByRole('button', { name: 'Настучать BPM' }));
  clock.mockReturnValue(1500);
  fireEvent.click(screen.getByRole('button', { name: 'Настучать BPM' }));
  expect(useLibraryStore.getState().setBpm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Применить BPM 120/ }));
  expect(useLibraryStore.getState().setBpm).toHaveBeenCalledWith('track', 120);
  clock.mockRestore();
});
