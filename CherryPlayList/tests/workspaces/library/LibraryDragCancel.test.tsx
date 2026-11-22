import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useDragDropStore } from '../../../src/shared/stores/dragDropStore';
import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

test('cancelling a library drag clears the target drag state', () => {
  render(
    <LibraryTrackRow
      track={{
        id: 'one',
        title: 'Song',
        artist: '',
        audioFilePath: 'C:/music/song.mp3',
        audioFileFormats: ['MP3'],
        tags: [],
      }}
      isSelected={false}
      onSelect={() => undefined}
    />,
  );
  useDragDropStore.getState().setDraggedItems({ type: 'files', paths: [], directories: [] });
  fireEvent.dragEnd(screen.getByRole('button', { name: /Song/ }));
  expect(useDragDropStore.getState().draggedItems).toBeNull();
});
