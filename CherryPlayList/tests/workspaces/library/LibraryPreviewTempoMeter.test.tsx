import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('the tempo proposal shows both BPM and meter and can still be removed', async () => {
  const remove = jest.fn();
  render(
    <LibraryWorkflowTrackRow
      fileRef="song.mp3"
      tagNames={['Swing']}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
      proposedTempo={{ bpm: 126, timeSignature: '3/4' }}
      onRemoveTempo={remove}
      density="wide"
      info="1 путь"
    />,
  );

  expect(screen.getByText('126 BPM · 3/4')).toBeVisible();
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Отключить BPM для трека «song.mp3»' }));
  expect(remove).toHaveBeenCalledTimes(1);
});
