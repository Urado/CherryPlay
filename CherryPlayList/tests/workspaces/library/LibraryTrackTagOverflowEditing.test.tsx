import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

test('opens all tags in a framed editor with the same removal and addition actions', async () => {
  const user = userEvent.setup();
  const assign = jest.fn();
  const toggle = jest.fn();
  const create = jest.fn();
  render(
    <LibraryTrackRow
      track={{
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: [],
        tags: ['Rock', 'Slow', 'Jazz'],
      }}
      visibleTagCount={1}
      availableTags={['Rock', 'Slow', 'Jazz', 'Soul']}
      isSelected
      onSelect={jest.fn()}
      onToggleTag={toggle}
      onAssignTag={assign}
      onCreateTag={create}
    />,
  );
  const reveal = screen.getByRole('button', { name: 'Ещё 2 тегов' });
  await user.click(reveal);
  const editor = within(screen.getByRole('dialog', { name: 'Теги' }));
  for (const name of ['Rock', 'Slow', 'Jazz']) {
    expect(editor.getByText(name)).toBeVisible();
    expect(editor.getByRole('button', { name: `Снять тег «${name}» с версии` })).toBeVisible();
  }
  await user.click(editor.getByRole('button', { name: 'Снять тег «Rock» с версии' }));
  expect(toggle).toHaveBeenCalledWith('Rock');

  await user.click(editor.getByRole('button', { name: 'Добавить тег к треку' }));
  const input = editor.getByRole('combobox');
  await user.type(input, 'So');
  await user.click(screen.getByRole('option', { name: 'Soul' }));
  expect(assign).toHaveBeenCalledWith('Soul');
  expect(input).toHaveFocus();

  await user.keyboard('{Escape}');
  expect(editor.queryByRole('combobox')).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Теги' })).not.toBeInTheDocument();
  expect(reveal).toHaveFocus();
});
