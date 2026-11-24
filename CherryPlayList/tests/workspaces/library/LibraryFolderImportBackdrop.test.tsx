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
  const { container } = render(
    <LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />,
  );
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  const overlay = container.querySelector('.modal-overlay');
  expect(overlay).toBeInTheDocument();
  fireEvent.click(overlay, { clientX: -1, clientY: -1 });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});
