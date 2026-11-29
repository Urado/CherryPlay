import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    showOpenFoldersDialog: jest.fn(),
    on: jest.fn(() => jest.fn()),
  },
}));

const invoke = () => jest.spyOn(ipcService, 'invoke');
const chooseFolder = () => jest.spyOn(ipcService, 'showOpenFoldersDialog');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const hasImportTag = (value: unknown): boolean => {
  if (!isRecord(value) || !isRecord(value.plan)) return false;
  const { plan } = value;
  return (
    Array.isArray(plan.tags) &&
    plan.tags.some(
      (tag: unknown) => isRecord(tag) && tag.name === 'Необработанные' && tag.type === 'Обычный',
    ) &&
    Array.isArray(plan.tracks) &&
    plan.tracks.some(
      (track: unknown) =>
        isRecord(track) &&
        Array.isArray(track.tagNames) &&
        track.tagNames.some((tagName: unknown) => tagName === 'Необработанные'),
    )
  );
};

const hasJobId = (value: unknown): boolean => isRecord(value) && typeof value.jobId === 'string';

const hasCall = (channel: string, matchesPayload: (payload: unknown) => boolean) =>
  invoke().mock.calls.some(
    ([calledChannel, payload]) => calledChannel === channel && matchesPayload(payload),
  );

beforeEach(() => {
  jest.clearAllMocks();
  chooseFolder().mockResolvedValue(['C:/Music']);
});

test('adds an existing library tag to all imported tracks from the shared tag autocomplete', async () => {
  const user = userEvent.setup();
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return Promise.resolve({
        plan: {
          tags: [{ name: 'Tango', type: 'Обычный' }],
          tracks: [{ sourcePaths: ['C:/Music/Tango/song.mp3'], tagNames: ['Tango'] }],
        },
        fileCount: 1,
        scanErrors: [],
      });
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: ['C:/Music/Tango/song.mp3'],
        alreadyImported: [],
        failed: [],
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn().mockResolvedValue(undefined)}
      existingTagTypes={{ Необработанные: 'general' }}
    />,
  );

  await user.click(screen.getByRole('button', { name: /Добавить папки…/ }));
  await screen.findByText('Аудиофайлов найдено');
  const tags = within(screen.getByRole('group', { name: 'Остальные теги' }));
  await user.click(tags.getByRole('button', { name: 'Добавить тег' }));
  await user.type(tags.getByRole('combobox'), 'Нео');
  await user.click(screen.getByRole('option', { name: 'Необработанные' }));
  expect(tags.getByRole('checkbox', { name: 'Необработанные' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Импортировать' }));

  expect(hasCall('library:importFolder', hasImportTag)).toBe(true);
});

test('cancels a folder scan and reports that it was cancelled', async () => {
  const user = userEvent.setup();
  let cancelScan!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport')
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

  await user.click(screen.getByRole('button', { name: /Добавить папки…/ }));
  await screen.findByText('Подсчёт файлов…');
  await user.click(screen.getByRole('button', { name: 'Остановить импорт' }));

  expect(hasCall('library:cancelFolderImport', hasJobId)).toBe(true);
  expect(await screen.findByText('Сканирование источников отменено')).toBeInTheDocument();
});

test('cancels a folder import and leaves the workflow in a settled state', async () => {
  const user = userEvent.setup();
  let cancelImport!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport') {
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

  await user.click(screen.getByRole('button', { name: /Добавить папки…/ }));
  await screen.findByText('Аудиофайлов найдено');
  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await user.click(await screen.findByRole('button', { name: 'Остановить импорт' }));

  expect(hasCall('library:cancelFolderImport', hasJobId)).toBe(true);
  expect(await screen.findByText('Импорт отменён')).toBeInTheDocument();
});
