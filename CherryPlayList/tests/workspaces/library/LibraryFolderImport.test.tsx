import '@testing-library/jest-dom';
import { act, render, screen, within } from '@testing-library/react';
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

const mockInvoke = () => jest.spyOn(ipcService, 'invoke');
const mockShowFolderDialog = () => jest.spyOn(ipcService, 'showOpenFoldersDialog');
const mockOn = () => jest.spyOn(ipcService, 'on');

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
  mockShowFolderDialog().mockResolvedValue(['C:/Music/Кросс']);
  mockInvoke().mockImplementation((channel, payload) => {
    if (channel === 'library:previewImport') {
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
        summary: {
          newRecords: 1,
          updatedRecords: 0,
          unchangedRecords: 0,
          failedSourcePaths: 0,
        },
        snapshot: {},
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  const onComplete = jest.fn().mockResolvedValue(undefined);
  render(<LibraryFolderImport disabled={false} onComplete={onComplete} existingTagTypes={{}} />);
  await screen.findByRole('heading', { name: 'Импорт библиотеки' });
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.');
  return { user, onComplete };
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('shows the hosted import screen and its preview', async () => {
  const user = userEvent.setup();
  mockShowFolderDialog().mockResolvedValue(['C:/Music/Кросс']);
  mockInvoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport') return Promise.resolve(clonePreview());
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: ['track'],
        alreadyImported: [],
        failed: [],
        summary: {
          newRecords: 1,
          updatedRecords: 0,
          unchangedRecords: 0,
          failedSourcePaths: 0,
        },
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  expect(screen.getByRole('heading', { name: 'Импорт библиотеки' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Добавить папки…' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  expect(
    await screen.findByText('Найдено аудиофайлов: 1. Одинаковые копии станут одной записью.'),
  ).toBeInTheDocument();
  expect(screen.getByText('C:/Music/Кросс')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Импортировать' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Отмена' })).toBeInTheDocument();
});

test('shows scan progress updates while folder preview is running', async () => {
  const user = userEvent.setup();
  let publishProgress: ((value: unknown) => void) | undefined;
  mockOn().mockImplementation((channel, listener) => {
    if (channel === 'library:folderImportProgress') publishProgress = listener;
    return jest.fn();
  });
  let finishPreview!: (value: ReturnType<typeof clonePreview>) => void;
  mockInvoke().mockReturnValue(
    new Promise((resolve) => {
      finishPreview = resolve;
    }),
  );
  mockShowFolderDialog().mockResolvedValue(['C:/Music/Кросс']);
  render(<LibraryFolderImport disabled={false} onComplete={jest.fn()} existingTagTypes={{}} />);

  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText('Подсчёт файлов…');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  const previewCall = mockInvoke().mock.calls.find(
    ([channel]) => channel === 'library:previewImport',
  );
  const previewPayload = previewCall?.[1];
  if (
    typeof previewPayload !== 'object' ||
    previewPayload === null ||
    !('jobId' in previewPayload) ||
    typeof previewPayload.jobId !== 'string'
  )
    throw new Error('Expected a folder scan job identifier');
  act(() => {
    publishProgress?.({
      jobId: previewPayload.jobId,
      processed: 3,
      total: 10,
      currentPath: 'Танго/song.mp3',
    });
  });

  expect(await screen.findByText('Поиск аудиофайлов: 3 из 10')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Поиск аудиофайлов' })).toHaveValue(3);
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
  const folderTags = within(screen.getByRole('group', { name: 'Остальные теги' }));
  const dances = within(screen.getByRole('group', { name: 'Танцы' }));
  await user.click(folderTags.getByRole('checkbox', { name: 'Танго' }));
  await user.click(dances.getByRole('button', { name: 'Добавить танец' }));
  await user.type(dances.getByRole('combobox', { name: 'Поиск тегов' }), 'На разбор');
  await user.click(dances.getByRole('button', { name: 'Добавить «На разбор»' }));

  expect(folderTags.getByRole('checkbox', { name: 'Танго' })).not.toBeChecked();
  expect(dances.getByRole('checkbox', { name: 'На разбор' })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  const importCall = mockInvoke().mock.calls.find(
    ([channel]) => channel === 'library:importFolder',
  );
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
    if (channel === 'library:previewImport') return Promise.resolve(clonePreview());
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: [],
        alreadyImported: [],
        failed: [{ path: 'C:/Music/Кросс/Танго/song.mp3', error: 'Файл занят' }],
        snapshot: {},
      });
    throw new Error(`Unexpected IPC channel: ${channel}`);
  });

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  expect(await screen.findByText('C:/Music/Кросс/Танго/song.mp3: Файл занят')).toBeInTheDocument();
});
