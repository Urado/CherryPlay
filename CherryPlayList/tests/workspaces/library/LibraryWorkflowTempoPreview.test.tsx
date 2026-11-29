import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

const baseProps = {
  fileRef: 'song.mp3',
  tagNames: [],
  isActive: false,
  isPlaying: false,
  onPlay: jest.fn(),
  onPause: jest.fn(),
};

test('shows a known BPM and meter as a tempo chip in wide preview rows', () => {
  render(<LibraryWorkflowTrackRow {...baseProps} density="wide" bpm={123} timeSignature="6/8" />);

  expect(screen.getByTitle('123 BPM · 6/8')).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Отключить BPM для трека «song.mp3»' }),
  ).not.toBeInTheDocument();
});

test('keeps known tempo available in the details for narrow preview rows', () => {
  render(
    <LibraryWorkflowTrackRow
      {...baseProps}
      density="added"
      bpm={98}
      timeSignature="3/4"
      detailsOpen
    />,
  );

  expect(screen.getByRole('dialog')).toHaveTextContent('98 BPM · 3/4');
});

test('does not invent tempo for an unanalyzed preview row', () => {
  render(<LibraryWorkflowTrackRow {...baseProps} density="wide" />);

  expect(screen.queryByText(/BPM/)).not.toBeInTheDocument();
});
