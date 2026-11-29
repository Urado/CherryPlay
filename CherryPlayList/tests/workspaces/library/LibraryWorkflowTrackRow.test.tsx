import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('uses the standard track row and plays the resolved source path', async () => {
  const onPlay = jest.fn();
  render(
    <LibraryWorkflowTrackRow
      fileRef="Tango/Slow/song.mp3"
      playablePath="C:/Music/Tango/Slow/song.mp3"
      tagNames={['Tango', 'Slow']}
      isActive={false}
      isPlaying={false}
      onPlay={onPlay}
      onPause={jest.fn()}
    />,
  );

  const row = screen.getByRole('button', { name: '— — song.mp3 —' });
  expect(row).toHaveClass('list-row', 'library-track-row');
  expect(screen.getByText('song.mp3')).toBeInTheDocument();
  expect(screen.getByTitle('C:/Music/Tango/Slow/song.mp3')).toBeInTheDocument();

  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Предпрослушать' }));

  expect(onPlay).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'song.mp3',
      audioFilePath: 'C:/Music/Tango/Slow/song.mp3',
      tags: ['Tango', 'Slow'],
    }),
  );
});

test('disables playback when there is no resolved source path', () => {
  render(
    <LibraryWorkflowTrackRow
      fileRef="Tango/song.mp3"
      tagNames={[]}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
    />,
  );

  expect(screen.getByRole('button', { name: 'Предпрослушивание недоступно' })).toBeDisabled();
});

test('does not expose workflow rows as project drag sources', () => {
  render(
    <LibraryWorkflowTrackRow
      fileRef="Tango/song.mp3"
      playablePath="C:/Music/Tango/song.mp3"
      tagNames={[]}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
    />,
  );
  const row = screen.getByRole('button', { name: '— — song.mp3 —' });
  const setData = jest.fn();
  const dataTransfer = { setData, effectAllowed: '' };
  expect(fireEvent.dragStart(row, { dataTransfer })).toBe(false);

  expect(row).not.toHaveAttribute('draggable', 'true');
  expect(dataTransfer.setData).not.toHaveBeenCalled();
});
