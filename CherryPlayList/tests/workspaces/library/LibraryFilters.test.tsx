import '@testing-library/jest-dom';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LibraryTrack } from '../../../src/workspaces/library/libraryData';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';

import { renderInLibraryApplication } from './libraryTestApplication';

const tracks: LibraryTrack[] = [
  {
    id: 'salsa',
    title: 'Salsa.mp3',
    artist: '',
    audioFileFormats: [],
    bpm: 120,
    tpm: 60,
    timeSignature: '4/4',
    tags: ['Salsa', 'Energetic'],
  },
  {
    id: 'waltz',
    title: 'Waltz.mp3',
    artist: '',
    audioFileFormats: [],
    bpm: 90,
    tpm: 30,
    timeSignature: '3/4',
    tags: ['Waltz', 'Romantic'],
  },
  {
    id: 'unknown',
    title: 'Unknown.mp3',
    artist: '',
    audioFileFormats: [],
    tags: ['Salsa', 'Romantic'],
  },
];

const setupLibrary = () => {
  useLibraryStore.setState({
    ready: true,
    tracks,
    availableTags: ['Salsa', 'Waltz', 'Energetic', 'Romantic'],
    tagTypesByName: { Salsa: 'dance', Waltz: 'dance' },
    groupTagsByGroupId: {},
    refresh: jest.fn().mockResolvedValue(undefined),
  });
  renderInLibraryApplication('library', 'catalog');
};

test('opens the collapsed filter panel with groups in the requested order', async () => {
  setupLibrary();

  expect(screen.queryByRole('group', { name: 'Темп и размер' })).not.toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Фильтры' }));

  const groups = ['Темп и размер', 'Танцы', 'Остальные теги'].map((name) =>
    screen.getByRole('group', { name }),
  );
  expect(
    groups[0].compareDocumentPosition(groups[1]) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    groups[1].compareDocumentPosition(groups[2]) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.getByLabelText('BPM от')).toBeInTheDocument();
  expect(screen.getByLabelText('BPM до')).toBeInTheDocument();
  expect(screen.getByLabelText('TPM от')).toBeInTheDocument();
  expect(screen.getByLabelText('TPM до')).toBeInTheDocument();
});

test('combines a BPM range and a selected musical size and clears them together', async () => {
  setupLibrary();

  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Фильтры' }));
  await user.type(screen.getByLabelText('BPM от'), '100');

  expect(screen.getByRole('button', { name: /Salsa.mp3/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Waltz.mp3/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Unknown.mp3/ })).not.toBeInTheDocument();

  await user.clear(screen.getByLabelText('BPM от'));
  const panel = screen.getByRole('group', { name: 'Темп и размер' });
  await user.click(within(panel).getByLabelText('3/4'));

  expect(screen.getByRole('button', { name: /Waltz.mp3/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Salsa.mp3/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Очистить фильтры' }));
  expect(screen.getByRole('button', { name: /Salsa.mp3/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Waltz.mp3/ })).toBeInTheDocument();
});

test('adds existing tags from the autocomplete and removes their filter chips', async () => {
  setupLibrary();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Фильтры' }));

  const dances = within(screen.getByRole('group', { name: 'Танцы' }));
  await user.click(dances.getByRole('button', { name: 'Выбрать танцы' }));
  const danceInput = dances.getByRole('combobox');
  expect(screen.getByRole('option', { name: 'Salsa' })).toBeVisible();
  expect(screen.queryByRole('option', { name: 'Romantic' })).not.toBeInTheDocument();
  await user.type(danceInput, 'sa');
  await user.keyboard('{ArrowDown}{Enter}');
  expect(dances.getByRole('button', { name: 'Убрать «Salsa» из фильтра' })).toBeVisible();
  expect(danceInput).toHaveFocus();
  expect(screen.queryByRole('button', { name: /Waltz.mp3/ })).not.toBeInTheDocument();

  const others = within(screen.getByRole('group', { name: 'Остальные теги' }));
  await user.click(others.getByRole('button', { name: 'Выбрать остальные теги' }));
  await user.type(others.getByRole('combobox'), 'mant');
  await user.click(screen.getByRole('option', { name: 'Romantic' }));
  expect(screen.getByRole('button', { name: /Unknown.mp3/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Salsa.mp3/ })).not.toBeInTheDocument();

  await user.click(dances.getByRole('button', { name: 'Убрать «Salsa» из фильтра' }));
  expect(screen.getByRole('button', { name: /Waltz.mp3/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Salsa.mp3/ })).not.toBeInTheDocument();
});
