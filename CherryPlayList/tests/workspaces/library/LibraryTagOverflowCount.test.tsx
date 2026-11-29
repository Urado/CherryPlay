import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryTagOverflow } from '../../../src/workspaces/library/LibraryTagOverflow';

test('shows the hidden tag count and read-only tags', async () => {
  render(<LibraryTagOverflow tags={['Rock', 'Slow']} ariaLabel="Ещё 2 тега" tagTypesByName={{}} />);
  const button = screen.getByRole('button', { name: 'Ещё 2 тега' });
  expect(button).toHaveTextContent(/^\+2$/);
  const user = userEvent.setup();
  await user.click(button);
  expect(screen.getByText('Rock')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Снять тег «Rock»' })).not.toBeInTheDocument();
});
