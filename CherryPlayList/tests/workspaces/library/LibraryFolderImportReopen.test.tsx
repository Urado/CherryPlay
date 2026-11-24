import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    showFolderDialog: jest.fn(),
    on: jest.fn(() => jest.fn()),
  },
}));

const invoke = () => jest.mocked(ipcService).invoke;
const chooseFolder = () => jest.mocked(ipcService).showFolderDialog;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  chooseFolder().mockResolvedValue('C:/Music');
});

const previewPlan = {
  tags: [
    { name: 'Tango', type: 'Обычный' },
    { name: 'Slow', type: 'Обычный' },
  ],
  tracks: [
    {
      sourcePaths: ['C:/Music/Tango/Slow/song.mp3'],
      tagNames: ['Tango', 'Slow'],
    },
  ],
};

const setupImport = async (user: ReturnType<typeof userEvent.setup>) => {
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport')
      return Promise.resolve({ plan: previewPlan, fileCount: 1, scanErrors: [] });
    if (channel === 'library:importFolder')
      return Promise.resolve({ imported: ['track'], alreadyImported: [], failed: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn().mockResolvedValue(undefined)}
      existingTagTypes={{}}
    />,
  );
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: /Выбрать папку/ }));
  await screen.findByText('Аудиофайлов найдено');
};

test('reopens the import dialog after a successful import', async () => {
  const user = userEvent.setup();
  await setupImport(user);

  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));

  expect(screen.queryByRole('dialog', { name: 'Импорт папки' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  expect(screen.getByRole('dialog', { name: 'Импорт папки' })).toBeInTheDocument();
});

test('keeps folder tag order when a tag checkbox is toggled', async () => {
  const user = userEvent.setup();
  await setupImport(user);
  const heading = screen.getByRole('heading', { name: 'Теги из папок' });
  const section = heading.parentElement as HTMLElement;
  const initialLabels = within(section)
    .getAllByRole('checkbox')
    .map((checkbox) => checkbox.parentElement?.textContent?.trim());

  await user.click(within(section).getByRole('checkbox', { name: /Tango/ }));

  const labelsAfterToggle = within(section)
    .getAllByRole('checkbox')
    .map((checkbox) => checkbox.parentElement?.textContent?.trim());
  expect(labelsAfterToggle).toEqual(initialLabels);
});
