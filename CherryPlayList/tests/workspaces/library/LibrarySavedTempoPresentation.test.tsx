import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

test('saved tempo and meter use the same compact presentation as a suggestion without a removal action', () => {
  render(
    <LibraryWorkflowTrackRow
      fileRef="song.wav"
      tagNames={[]}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
      bpm={120}
      tpm={30}
      timeSignature="4/4"
      info="Новые теги"
      density="wide"
    />,
  );

  expect(screen.getByText('120 BPM · 4/4')).toBeVisible();
  expect(screen.queryByRole('button', { name: /отключить bpm/i })).not.toBeInTheDocument();
  const detailsButton = screen.getByRole('button', { name: 'Подробнее о треке «song.wav»' });
  expect(detailsButton).toHaveAccessibleDescription('120 BPM · 30 TPM · 4/4 · Новые теги');
});
