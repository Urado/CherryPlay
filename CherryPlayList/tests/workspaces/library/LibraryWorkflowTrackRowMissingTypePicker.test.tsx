import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('keeps the missing dance picker available in track details when only general tags are proposed', async () => {
  const user = userEvent.setup();
  const onToggleTag = jest.fn();

  render(
    <LibraryWorkflowTrackRow
      fileRef="Tango/Slow/song.mp3"
      playablePath="C:/Music/Tango/Slow/song.mp3"
      tagNames={['GeneralProposal']}
      tagTypesByName={{ GeneralProposal: 'general' }}
      availableTagNames={['GeneralProposal']}
      onToggleTag={onToggleTag}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  const dancePicker = within(details).getByRole('button', { name: 'Добавить танец к треку' });

  await user.click(dancePicker);

  expect(await screen.findByRole('status')).toHaveTextContent('Теги не найдены');
  expect(onToggleTag).not.toHaveBeenCalled();
});
