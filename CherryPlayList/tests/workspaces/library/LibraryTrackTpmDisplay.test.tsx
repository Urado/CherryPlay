import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

const baseTrack = {
  id: 'track',
  title: 'Test track',
  artist: 'Test artist',
  audioFileFormats: [],
  tags: [],
};

const renderTrack = (track: typeof baseTrack & { tpm?: number }, workflowPreview = false) =>
  render(
    <LibraryTrackRow
      track={track}
      isSelected={false}
      onSelect={jest.fn()}
      workflowPreview={workflowPreview}
    />,
  );

test('shows TPM in the library row and a dash when it is unknown', () => {
  const { rerender } = renderTrack({ ...baseTrack, tpm: 32 });

  expect(screen.getByTitle('Тактов в минуту: 32 TPM')).toHaveTextContent('32');

  rerender(<LibraryTrackRow track={baseTrack} isSelected={false} onSelect={jest.fn()} />);

  expect(screen.getByTitle('Тактов в минуту не определён')).toHaveTextContent('—');
});

test('rounds fractional TPM to an integer in the library row and tooltip', () => {
  renderTrack({ ...baseTrack, tpm: 30.6 });

  expect(screen.getByTitle('Тактов в минуту: 31 TPM')).toHaveTextContent('31');
  expect(screen.queryByText('30.6')).not.toBeInTheDocument();
});

test('does not add the TPM cell to workflow previews', () => {
  renderTrack({ ...baseTrack, tpm: 32 }, true);

  expect(screen.queryByTitle('Тактов в минуту: 32 TPM')).not.toBeInTheDocument();
});
