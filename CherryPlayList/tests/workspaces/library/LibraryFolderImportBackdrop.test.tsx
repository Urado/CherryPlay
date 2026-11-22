import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: { invoke: jest.fn(), showFolderDialog: jest.fn(), on: jest.fn(() => jest.fn()) },
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

test('closes on the backdrop and can be opened again', async () => {
  const user = userEvent.setup();
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  const dialog = screen.getByRole('dialog', { name: 'Импорт папки' });
  fireEvent.click(dialog, { clientX: -1, clientY: -1 });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});
