import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

test('removes an assigned tag from the selected track', () => {
  const removeTag = jest.fn();
  render(
    <LibraryTrackRow
      track={{ id: 'track', title: 'Track', artist: '', audioFileFormats: [], tags: ['Jazz'] }}
      isSelected
      onSelect={jest.fn()}
      onToggleTag={removeTag}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Снять тег «Jazz» с версии' }));
  expect(removeTag).toHaveBeenCalledWith('Jazz');
});
