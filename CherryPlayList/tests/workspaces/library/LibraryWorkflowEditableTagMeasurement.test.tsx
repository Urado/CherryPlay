import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('accounts for remove buttons when deciding which tags fit', () => {
  const bounds = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const width = this.classList.contains('library-workflow-track-row__chips')
      ? 115
      : this.classList.contains('library-tag-chip')
        ? this.querySelector('.cp-chip__remove') ? 65 : 40
        : 0;
    return { width, height: 24, top: 0, bottom: 24, left: 0, right: width, x: 0, y: 0, toJSON: () => ({}) };
  });
  render(<LibraryWorkflowTrackRow fileRef="song.mp3" density="wide" tagNames={['Rock', 'Slow']}
    isActive={false} isPlaying={false} onPlay={jest.fn()} onPause={jest.fn()} onToggleTag={jest.fn()} />);
  const group = screen.getByRole('group', { name: 'Добавляемые теги' });
  expect(within(group).getByText('Rock')).toBeVisible();
  expect(within(group).queryByText('Slow')).not.toBeInTheDocument();
  expect(within(group).getByRole('button', { name: /скрытых добавляемых тегов/ })).toBeVisible();
  bounds.mockRestore();
});
