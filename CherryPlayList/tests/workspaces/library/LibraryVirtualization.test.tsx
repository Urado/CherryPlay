import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

test('renders a bounded window and reaches tracks at the end and through search', async () => {
  const selectTrack = jest.fn();
  useLibraryStore.setState({
    ready: true,
    tracks: Array.from({ length: 1000 }, (_, index) => ({
      id: String(index),
      title: `Track ${index}`,
      artist: '',
      audioFileFormats: ['MP3'],
      audioFilePath: `/${index}.mp3`,
      tags: [],
    })),
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    selectTrack,
    refresh: jest.fn().mockResolvedValue(undefined),
  });
  render(<LibraryView workspaceId="library" zoneId="catalog" />);
  const list = screen.getByRole('region', { name: 'Треки библиотеки' });
  expect(screen.getAllByText(/^Track \d+$/).length).toBeLessThan(100);
  expect(screen.getByText('Track 0')).toBeInTheDocument();
  expect(screen.queryByText('Track 999')).not.toBeInTheDocument();

  fireEvent.scroll(list, { target: { scrollTop: 40000 } });
  fireEvent.click(screen.getByText('Track 999'));
  expect(selectTrack).toHaveBeenCalledWith('999');

  fireEvent.change(screen.getByRole('searchbox', { name: 'Поиск по названию' }), {
    target: { value: 'Track 10' },
  });
  expect(await screen.findByText('Track 10')).toBeInTheDocument();
});
