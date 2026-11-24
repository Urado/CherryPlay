import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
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

test('adds an existing library tag to all imported tracks from the shared tag picker', async () => {
  const user = userEvent.setup();
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport')
      return Promise.resolve({
        plan: {
          tags: [{ name: 'Tango', type: 'Обычный' }],
          tracks: [{ sourcePaths: ['C:/Music/Tango/song.mp3'], tagNames: ['Tango'] }],
        },
        fileCount: 1,
        scanErrors: [],
      });
    if (channel === 'library:importFolder')
      return Promise.resolve({ imported: ['C:/Music/Tango/song.mp3'], alreadyImported: [], failed: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn().mockResolvedValue(undefined)}
      existingTagTypes={{ Необработанные: 'general' }}
    />,
  );

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: /Выбрать папку/ }));
  await screen.findByText('Аудиофайлов найдено');
  await user.click(screen.getByRole('button', { name: 'Общие теги для импорта' }));
  await user.click(screen.getByRole('checkbox', { name: /Необработанные/ }));
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));

  expect(invoke()).toHaveBeenCalledWith(
    'library:importFolder',
    expect.objectContaining({
      plan: expect.objectContaining({
        tags: expect.arrayContaining([{ name: 'Необработанные', type: 'Обычный' }]),
        tracks: [
          expect.objectContaining({
            tagNames: expect.arrayContaining(['Необработанные']),
          }),
        ],
      }),
    }),
  );
});

test('cancels a folder scan and reports that it was cancelled', async () => {
  const user = userEvent.setup();
  let cancelScan!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport')
      return new Promise((_resolve, reject) => {
        cancelScan = reject;
      });
    if (channel === 'library:cancelFolderImport') {
      cancelScan(new DOMException('Cancelled', 'AbortError'));
      return Promise.resolve({ cancelled: true });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: /Выбрать папку/ }));
  await screen.findByText('Подсчёт файлов…');
  await user.click(screen.getByRole('button', { name: 'Остановить импорт' }));

  expect(invoke()).toHaveBeenCalledWith(
    'library:cancelFolderImport',
    expect.objectContaining({ jobId: expect.any(String) }),
  );
  expect(await screen.findByText('Импорт отменён')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await screen.findByRole('dialog', { name: 'Импорт папки' });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('Escape cancels an active folder scan and closes the dialog when cancellation settles', async () => {
  const user = userEvent.setup();
  let cancelScan!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport')
      return new Promise((_resolve, reject) => {
        cancelScan = reject;
      });
    if (channel === 'library:cancelFolderImport') {
      cancelScan(new DOMException('Cancelled', 'AbortError'));
      return Promise.resolve({ cancelled: true });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: /Выбрать папку/ }));
  await screen.findByText('Подсчёт файлов…');
  const dialog = screen.getByRole('dialog', { name: 'Импорт папки' });

  act(() => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });

  expect(invoke()).toHaveBeenCalledWith(
    'library:cancelFolderImport',
    expect.objectContaining({ jobId: expect.any(String) }),
  );
  expect(await screen.findByText('Импорт отменён')).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Импорт папки' })).not.toBeInTheDocument();
});

test('cancels a folder import and leaves the dialog in a settled state', async () => {
  const user = userEvent.setup();
  let cancelImport!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport') {
      return Promise.resolve({
        plan: {
          tags: [{ name: 'Music', type: 'Обычный' }],
          tracks: [{ sourcePaths: ['C:/Music/song.mp3'], tagNames: ['Music'] }],
        },
        fileCount: 1,
        scanErrors: [],
      });
    }
    if (channel === 'library:importFolder')
      return new Promise((_resolve, reject) => {
        cancelImport = reject;
      });
    if (channel === 'library:cancelFolderImport') {
      cancelImport(new DOMException('Cancelled', 'AbortError'));
      return Promise.resolve({ cancelled: true });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: /Выбрать папку/ }));
  await screen.findByText('Аудиофайлов найдено');
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));
  await user.click(await screen.findByRole('button', { name: 'Остановить импорт' }));

  expect(invoke()).toHaveBeenCalledWith(
    'library:cancelFolderImport',
    expect.objectContaining({ jobId: expect.any(String) }),
  );
  expect(await screen.findByText('Импорт отменён')).toBeInTheDocument();
});
