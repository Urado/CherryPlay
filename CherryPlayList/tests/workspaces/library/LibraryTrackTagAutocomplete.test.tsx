import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import type { LibraryTagType } from '../../../src/workspaces/library/libraryData';
import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

const onSelect = jest.fn();
const assignTag = jest.fn();
const createTag = jest.fn();

const TrackWithTags = () => {
  const [tags, setTags] = useState(['Tango']);
  const [tagTypes, setTagTypes] = useState<Record<string, LibraryTagType>>({
    Tango: 'dance',
    Waltz: 'dance',
    'Slow Waltz': 'dance',
    Warm: 'general',
    Workout: 'general',
  });

  return (
    <LibraryTrackRow
      track={{ id: 'track', title: 'Track', artist: '', audioFileFormats: [], tags }}
      availableTags={Object.keys(tagTypes)}
      tagTypesByName={tagTypes}
      isSelected
      onSelect={onSelect}
      onToggleTag={(tag) => {
        assignTag(tag);
        setTags((current) => [...current, tag]);
      }}
      onCreateTag={(tag, type) => {
        createTag(tag, type);
        setTagTypes((current) => ({ ...current, [tag]: type }));
        setTags((current) => [...current, tag]);
      }}
    />
  );
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('offers only unassigned prefix matches of the chosen type and keeps the inline field open', async () => {
  const user = userEvent.setup();
  render(<TrackWithTags />);

  const danceTags = within(screen.getByRole('group', { name: 'Танец' }));
  const addDance = danceTags.getByRole('button', { name: 'Добавить танец к треку' });
  await user.click(addDance);
  const input = danceTags.getByRole('combobox');
  expect(input).toHaveFocus();
  expect(addDance).toHaveAttribute('aria-expanded', 'true');
  expect(screen.queryByText('Тип нового тега')).not.toBeInTheDocument();

  await user.type(input, 'wa');
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Waltz']);
  await user.click(screen.getByRole('option', { name: 'Waltz' }));

  expect(assignTag).toHaveBeenCalledWith('Waltz');
  expect(danceTags.getByText('Waltz')).toBeVisible();
  expect(input).toHaveValue('');
  expect(input).toHaveFocus();
  await user.type(input, 'wal');
  expect(screen.queryByRole('option', { name: 'Waltz' })).not.toBeInTheDocument();
  expect(onSelect).not.toHaveBeenCalled();
});

test('confirms new tags in their own group and prevents case-insensitive duplicates', async () => {
  const user = userEvent.setup();
  render(<TrackWithTags />);

  const generalTags = within(screen.getByRole('group', { name: 'Теги' }));
  const addTag = generalTags.getByRole('button', { name: 'Добавить тег к треку' });
  addTag.focus();
  await user.keyboard('{Enter}');
  const input = generalTags.getByRole('combobox');
  expect(input).toHaveFocus();

  await user.type(input, 'tAnGo');
  expect(generalTags.queryByRole('button', { name: 'Добавить «tAnGo»' })).not.toBeInTheDocument();
  await user.clear(input);
  await user.type(input, ' warm ');
  expect(generalTags.queryByRole('button', { name: /Добавить «/ })).not.toBeInTheDocument();
  await user.keyboard('{ArrowDown}{Enter}');
  expect(assignTag).toHaveBeenCalledWith('Warm');

  await user.type(input, '  Late night  ');
  expect(createTag).not.toHaveBeenCalled();
  await user.click(generalTags.getByRole('button', { name: 'Добавить «Late night»' }));
  expect(createTag).toHaveBeenCalledWith('Late night', 'general');
  expect(input).toHaveValue('');
  expect(input).toHaveFocus();

  await user.keyboard('{Escape}');
  expect(generalTags.queryByRole('combobox')).not.toBeInTheDocument();
  expect(addTag).toHaveFocus();
});

test('allows creating a dance tag while another dance matches the prefix', async () => {
  const user = userEvent.setup();
  render(<TrackWithTags />);

  const danceTags = within(screen.getByRole('group', { name: 'Танец' }));
  await user.click(danceTags.getByRole('button', { name: 'Добавить танец к треку' }));
  const input = danceTags.getByRole('combobox');
  await user.type(input, 'Wal');
  expect(screen.getByRole('option', { name: 'Waltz' })).toBeVisible();

  await user.click(danceTags.getByRole('button', { name: 'Добавить «Wal»' }));
  expect(createTag).toHaveBeenCalledWith('Wal', 'dance');
  expect(assignTag).not.toHaveBeenCalled();
  expect(input).toHaveFocus();
});
