import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryTagOverflow } from '../../../src/workspaces/library/LibraryTagOverflow';

test('shows the hidden tag count once and keeps the tags editable', async () => {
  const onToggle = jest.fn();
  render(
    <LibraryTagOverflow
      tags={['Rock', 'Slow']}
      ariaLabel="Ещё 2 тега"
      tagTypesByName={{}}
      onToggle={onToggle}
    />,
  );
  const button = screen.getByRole('button', { name: 'Ещё 2 тега' });
  expect(button).toHaveTextContent(/^\+2$/);
  await userEvent.setup().click(button);
  await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Rock' }));
  expect(onToggle).toHaveBeenCalledWith('Rock');
});
