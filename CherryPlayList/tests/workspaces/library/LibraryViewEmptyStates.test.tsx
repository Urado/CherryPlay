import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import type { LibraryTrack } from '../../../src/workspaces/library/libraryData';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

import { renderInLibraryApplication } from './libraryTestApplication';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    showOpenFileDialog: jest.fn(),
    showFolderDialog: jest.fn(),
    on: jest.fn(() => jest.fn()),
  },
}));

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

const emptySnapshot = { tracks: [], tags: [], groups: [] };
const track = (title: string): LibraryTrack => ({
  id: 'track-1',
  title,
  artist: '',
  audioFileFormats: ['MP3'],
  audioFilePath: '/music/track.mp3',
  tags: [],
});

const resetStore = (tracks: LibraryTrack[] = []) => {
  useLibraryStore.setState({
    snapshot: emptySnapshot,
    ready: true,
    selectedTrackId: tracks.length ? 'track-1' : null,
    busy: false,
    workflowLocked: false,
    error: null,
    tracks,
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    refresh: jest.fn().mockResolvedValue(undefined),
  });
};

const mockSelectedDirectory = (selectedDirectory: string) => {
  jest.spyOn(ipcService, 'invoke').mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog')
      return Promise.resolve({
        status: 'already-exists',
        selectedDirectory,
        snapshot: emptySnapshot,
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
};

const getLibraryDirectory = () =>
  (useLibraryStore.getState() as unknown as { libraryDirectory?: string | null }).libraryDirectory;

beforeEach(() => {
  jest.clearAllMocks();
  resetStore();
});

test('distinguishes an empty catalog from a search with no matches and offers to clear filters', async () => {
  resetStore([track('Long track title.mp3')]);

  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  expect(screen.queryByText('Библиотека пуста')).not.toBeInTheDocument();
  await user.type(screen.getByRole('searchbox', { name: 'Поиск по названию' }), 'missing title');

  expect(await screen.findByText('Совпадений нет')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));

  expect(screen.getByRole('searchbox', { name: 'Поиск по названию' })).toHaveValue('');
  expect(screen.getByRole('button', { name: /Long track title\.mp3/ })).toBeInTheDocument();
});

test('hides catalog controls and column headings when the selected catalog is empty', () => {
  renderInLibraryApplication('library', 'catalog');

  expect(screen.getByText('Библиотека пуста')).toBeInTheDocument();
  expect(screen.queryByRole('searchbox', { name: 'Поиск по названию' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Теги' })).not.toBeInTheDocument();
  expect(
    screen.queryByText('BPM', { selector: '.library-workspace__columns span' }),
  ).not.toBeInTheDocument();
});

test('shows an open-library action before a folder has been selected', () => {
  useLibraryStore.setState({ ready: false });
  renderInLibraryApplication('library', 'catalog');

  expect(screen.getByRole('button', { name: 'Открыть библиотеку…' })).toBeInTheDocument();
});

test('shows a selected empty root independently of track paths and exposes its full path', async () => {
  mockSelectedDirectory('D:/Audio/Музыка');
  await act(async () => {
    await useLibraryStore.getState().chooseCatalog();
  });

  renderInLibraryApplication('library', 'catalog');

  expect(screen.getByText('Музыка')).toBeInTheDocument();
  expect(screen.getByTitle('D:/Audio/Музыка')).toBeInTheDocument();
  expect(getLibraryDirectory()).toBe('D:/Audio/Музыка');
});

test('offers rescan and folder import for an empty selected library', async () => {
  mockSelectedDirectory('D:/Audio/Музыка');
  await act(async () => {
    await useLibraryStore.getState().chooseCatalog();
  });

  renderInLibraryApplication('library', 'catalog');

  expect(screen.getByRole('button', { name: 'Пересканировать' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Импортировать папку' })).toBeInTheDocument();
});

test('explains workflow locking and provides a route back to its active operation', () => {
  useLibraryStore.setState({ ready: true, workflowLocked: true });

  renderInLibraryApplication('library', 'catalog');

  expect(screen.getByText('Редактирование недоступно до завершения операции.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Перейти к операции' })).toBeInTheDocument();
});

test('keeps the full track name in the keyboard accessible row name', async () => {
  const title = 'A very long track title that remains available without hovering.mp3';
  resetStore([track(title)]);

  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  const trackRow = screen.getByRole('button', { name: new RegExp(title) });
  trackRow.focus();
  expect(trackRow).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(trackRow).toHaveAttribute('aria-pressed', 'true');
});

test('explains why the track details are empty when the catalog has no records', () => {
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  expect(
    screen.getByRole('status', {
      name: /Добавьте записи в библиотеку, чтобы увидеть сведения о треке/,
    }),
  ).toBeInTheDocument();
});
