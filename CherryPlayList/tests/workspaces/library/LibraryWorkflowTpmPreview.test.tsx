import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('shows a known TPM in narrow preview details', () => {
  render(
    <LibraryWorkflowTrackRow
      fileRef="song.mp3"
      tagNames={[]}
      tpm={384}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
      detailsOpen
    />,
  );

  expect(screen.getByRole('dialog')).toHaveTextContent('384 TPM');
});
