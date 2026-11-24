import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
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

const mockInvoke = () => jest.mocked(ipcService).invoke;
const mockShowFolderDialog = () => jest.mocked(ipcService).showFolderDialog;
const mockOn = () => jest.mocked(ipcService).on;

const expectSharedModal = (dialog: HTMLElement) => {
  const overlays = document.querySelectorAll('.modal-overlay');
  const contents = document.querySelectorAll('.modal-content');
  expect(overlays).toHaveLength(1);
  expect(contents).toHaveLength(1);
  expect(overlays[0]).toContainElement(contents[0] as HTMLElement);
  expect(contents[0]).toBe(dialog);
  expect(dialog).toHaveAttribute('role', 'dialog');
  expect(dialog).toHaveAttribute('aria-modal', 'true');
};

const folderPlan = {
  tags: [
    { name: 'Кросс', type: 'Обычный' },
    { name: 'Танго', type: 'Обычный' },
    { name: 'Необработанные', type: 'Обычный' },
  ],
  tracks: [
    {
      sourcePaths: ['C:/Music/Кросс/Танго/song.mp3'],
      tagNames: ['Кросс', 'Танго', 'Необработанные'],
    },
  ],
};

const preview = {
  plan: folderPlan,
  fileCount: 1,
  scanErrors: [{ path: 'C:/Music/Кросс/locked', error: 'Доступ запрещён' }],
};

const clonePreview = (sharedTagNames: string[] = []) => {
  const result = {
    fileCount: preview.fileCount,
    scanErrors: preview.scanErrors.map((error) => ({ ...error })),
    plan: {
      tags: preview.plan.tags.map((tag) => ({ ...tag })),
      tracks: preview.plan.tracks.map((track) => ({
        ...track,
        sourcePaths: [...track.sourcePaths],
        tagNames: [...track.tagNames],
      })),
    },
  };
  for (const name of sharedTagNames) {
    result.plan.tags.push({ name, type: 'Обычный' });
    for (const track of result.plan.tracks) track.tagNames.push(name);
  }
  return result;
};

const setup = async () => {
  const user = userEvent.setup();
  mockShowFolderDialog().mockResolvedValue('C:/Music/Кросс');
  mockInvoke().mockImplementation((channel, payload) => {
    if (channel === 'library:previewFolderImport') {
      const body = payload as Record<string, unknown>;
      const sharedTagNames = Array.isArray(body.sharedTagNames)
        ? body.sharedTagNames.filter((name): name is string => typeof name === 'string')
        : [];
      return Promise.resolve(clonePreview(sharedTagNames));
    }
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: ['track'],
        alreadyImported: [],
        failed: [],
        snapshot: {},
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  const onComplete = jest.fn().mockResolvedValue(undefined);
  render(<LibraryFolderImport disabled={false} onComplete={onComplete} existingTagTypes={{}} />);
  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await screen.findByRole('dialog', { name: 'Импорт папки' });
  await user.click(screen.getByRole('button', { name: 'Выбрать папку…' }));
  await screen.findByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.');
  return { user, onComplete };
};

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
});

test('opens the import dialog before asking for a folder', async () => {
  const user = userEvent.setup();
  mockShowFolderDialog().mockResolvedValue(null);
  mockInvoke().mockResolvedValue(undefined);
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));

  expect(screen.getByRole('dialog', { name: 'Импорт папки' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Выбрать папку…' })).toBeInTheDocument();
  expect(mockShowFolderDialog()).not.toHaveBeenCalled();
});

test('uses the shared modal shell before and after choosing an import folder', async () => {
  const user = userEvent.setup();
  mockShowFolderDialog().mockResolvedValue('C:/Music/Кросс');
  mockInvoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport') return Promise.resolve(clonePreview());
    if (channel === 'library:importFolder')
      return Promise.resolve({ imported: ['track'], alreadyImported: [], failed: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: 'Импортировать папку…' }));
  const dialogBeforeFolder = await screen.findByRole('dialog', { name: 'Импорт папки' });
  expectSharedModal(dialogBeforeFolder);
  expect(dialogBeforeFolder).toContainElement(
    screen.getByRole('heading', { name: 'Импорт папки' }),
  );
  expect(
    within(dialogBeforeFolder).getByRole('button', { name: 'Выбрать папку…' }),
  ).toBeInTheDocument();

  await user.click(within(dialogBeforeFolder).getByRole('button', { name: 'Выбрать папку…' }));
  await screen.findByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.');
  const dialogAfterFolder = screen.getByRole('dialog', { name: 'Импорт папки' });
  expectSharedModal(dialogAfterFolder);
  expect(dialogAfterFolder).toContainElement(screen.getByText('Источник: Кросс'));
  expect(
    within(dialogAfterFolder).getByRole('button', { name: 'Импортировать', exact: true }),
  ).toBeInTheDocument();
  expect(within(dialogAfterFolder).getByRole('button', { name: 'Отмена' })).toBeInTheDocument();
});

test('shows scan progress updates while folder preview is running', async () => {
  const user = userEvent.setup();
  let publishProgress: ((value: unknown) => void) | undefined;
  mockOn().mockImplementation((_channel, listener) => {
    publishProgress = listener;
    return jest.fn();
  });
  let finishPreview!: (value: ReturnType<typeof clonePreview>) => void;
  mockInvoke().mockReturnValue(
    new Promise((resolve) => {
      finishPreview = resolve;
    }),
  );
  mockShowFolderDialog().mockResolvedValue('C:/Music/Кросс');
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: /импортировать папку/i }));
  await user.click(screen.getByRole('button', { name: 'Выбрать папку…' }));
  await screen.findByText('Подсчёт файлов…');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  const previewCall = mockInvoke().mock.calls.find(
    ([channel]) => channel === 'library:previewFolderImport',
  );
  const previewPayload = previewCall?.[1];
  if (
    typeof previewPayload !== 'object' ||
    previewPayload === null ||
    !('jobId' in previewPayload) ||
    typeof previewPayload.jobId !== 'string'
  )
    throw new Error('Expected a folder scan job identifier');
  publishProgress?.({
    jobId: previewPayload.jobId,
    processed: 3,
    total: 10,
    currentPath: 'Танго/song.mp3',
  });

  expect(await screen.findByText('Обработано 3 из 10')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Прогресс сканирования' })).toHaveAttribute(
    'value',
    '3',
  );
  expect(screen.getByText('Танго/song.mp3')).toBeInTheDocument();

  finishPreview(clonePreview());
  await screen.findByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.');
});

test('previews a readable folder and explains scan errors by path', async () => {
  await setup();

  expect(
    screen.getByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.'),
  ).toBeInTheDocument();
  expect(screen.getByText('C:/Music/Кросс/locked: Доступ запрещён')).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /Танго/ })).toBeChecked();
});

test('keeps folder tags deselected after adding a shared tag and applies the selected plan', async () => {
  const { user, onComplete } = await setup();
  await user.click(screen.getByRole('checkbox', { name: /Танго/ }));
  await user.click(screen.getByRole('button', { name: 'Общие теги для импорта' }));
  await user.type(screen.getByLabelText('Поиск тегов'), 'На разбор');
  await user.selectOptions(screen.getByLabelText('Тип нового тега'), 'dance');
  await user.click(screen.getByRole('button', { name: 'Добавить «На разбор»' }));

  const folderTagSection = screen.getByRole('heading', { name: 'Теги из папок' }).closest('section');
  if (!folderTagSection) throw new Error('Expected a folder tag section');
  await waitFor(() => {
    expect(within(folderTagSection).getByRole('checkbox', { name: /Танго/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /На разбор/ })).toBeChecked();
  });
  expect(await within(folderTagSection).findByRole('checkbox', { name: /Танго/ })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: /На разбор/ })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));
  const importCall = mockInvoke().mock.calls.find(([channel]) => channel === 'library:importFolder');
  const importPayload = importCall?.[1];
  if (
    typeof importPayload !== 'object' ||
    importPayload === null ||
    !('jobId' in importPayload) ||
    typeof importPayload.jobId !== 'string' ||
    !('plan' in importPayload)
  )
    throw new Error('Expected an import plan with a job identifier');
  expect(importPayload.jobId).not.toBe('');
  expect(importPayload.plan).toEqual({
    tags: [
      { name: 'Кросс', type: 'Обычный' },
      { name: 'Необработанные', type: 'Обычный' },
      { name: 'На разбор', type: 'Танец' },
    ],
    tracks: [
      {
        sourcePaths: ['C:/Music/Кросс/Танго/song.mp3'],
        tagNames: ['Кросс', 'Необработанные', 'На разбор'],
      },
    ],
  });
  expect(onComplete).toHaveBeenCalledTimes(1);
});

test('shows the path and reason for individual import failures', async () => {
  const { user } = await setup();
  mockInvoke().mockImplementation((channel) => {
    if (channel === 'library:previewFolderImport') return Promise.resolve(clonePreview());
    if (channel === 'library:importFolder')
      return {
        imported: [],
        alreadyImported: [],
        failed: [{ path: 'C:/Music/Кросс/Танго/song.mp3', error: 'Файл занят' }],
        snapshot: {},
      };
    throw new Error(`Unexpected IPC channel: ${channel}`);
  });

  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));
  expect(await screen.findByText('C:/Music/Кросс/Танго/song.mp3: Файл занят')).toBeInTheDocument();
});
