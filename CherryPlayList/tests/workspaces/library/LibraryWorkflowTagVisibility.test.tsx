import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

const props = {
  fileRef: 'Music/song.mp3',
  tagNames: ['Rock', 'Slow', 'Cover'],
  isActive: false,
  isPlaying: false,
  onPlay: jest.fn(),
  onPause: jest.fn(),
};

test('shows three short tags on a wide row', () => {
  render(<LibraryWorkflowTrackRow {...props} density="wide" />);
  const tags = screen.getByRole('group', { name: 'Добавляемые теги' });
  expect(within(tags).getByText('Rock')).toBeVisible();
  expect(within(tags).getByText('Slow')).toBeVisible();
  expect(within(tags).getByText('Cover')).toBeVisible();
});

test('keeps tags accessible through details on a narrow row', async () => {
  render(<LibraryWorkflowTrackRow {...props} density="added" />);
  await userEvent.setup().click(screen.getByRole('button', { name: /Подробнее о треке/ }));
  const details = screen.getByRole('dialog', { name: /Сведения о треке/ });
  expect(within(details).getByText('Rock')).toBeVisible();
  expect(within(details).getByText('Slow')).toBeVisible();
  expect(within(details).getByText('Cover')).toBeVisible();
});
