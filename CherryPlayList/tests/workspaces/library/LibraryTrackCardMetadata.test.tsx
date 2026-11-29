import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

test('keeps track duration available in the card when catalog columns are hidden', () => {
  useLibraryStore.setState({
    ready: true,
    selectedTrackId: 'duration-track',
    tracks: [
      {
        id: 'duration-track',
        title: 'Duration fixture.wav',
        artist: '',
        audioFileFormats: ['WAV'],
        tags: [],
        durationSeconds: 203,
      },
    ],
  });

  render(<LibraryTrackGroupView workspaceId="library-track-group" zoneId="library-card" />);

  expect(screen.getByText('Длительность 3:23')).toBeVisible();
});
