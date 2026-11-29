import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('a calculated tempo is offered as a removable proposal in the preview', async () => {
  const onRemoveTempo = jest.fn();
  render(
    <LibraryWorkflowTrackRow
      fileRef="song.mp3"
      tagNames={['Swing']}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
      proposedTempo={{ bpm: 123, timeSignature: '4/4' }}
      onRemoveTempo={onRemoveTempo}
    />,
  );

  expect(screen.getByText(/123 BPM/)).toBeInTheDocument();
  await userEvent.setup().click(screen.getByRole('button', { name: /отключить.*bpm/i }));
  expect(onRemoveTempo).toHaveBeenCalledTimes(1);
});
