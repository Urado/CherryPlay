import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('uses short tag column labels and exposes the full path change summary accessibly', async () => {
  const user = userEvent.setup();

  render(
    <LibraryWorkflowTrackRow
      fileRef="Folder/changed-song.mp3"
      playablePath="C:/Music/Folder/changed-song.mp3"
      tagNames={['FreshTag']}
      existingTagNames={['SavedTag']}
      info="Новый путь"
      density="wide"
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
      tagTypesByName={{ FreshTag: 'general', SavedTag: 'general' }}
    />,
  );

  expect(screen.getByText('Добавятся')).toBeInTheDocument();
  expect(screen.getByText('Уже есть')).toBeInTheDocument();

  const detailsButton = screen.getByRole('button', {
    name: 'Подробнее о треке «changed-song.mp3»',
  });
  expect(detailsButton).toHaveAccessibleDescription('Новый путь');

  await user.click(detailsButton);
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «changed-song.mp3»' });
  expect(within(details).getByText('Новый путь')).toBeInTheDocument();
  expect(within(details).getByRole('group', { name: 'Существующие теги' })).toHaveTextContent(
    'SavedTag',
  );
  expect(within(details).getByRole('group', { name: 'Добавляемые теги' })).toHaveTextContent(
    'FreshTag',
  );
});
