import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';
import { LibraryScanReview } from '../../../src/workspaces/library/LibraryScanReview';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

const plan: LibraryScanPlan = {
  tags: [],
  tracks: [
    {
      kind: 'changed-path',
      fileRefs: ['song.mp3'],
      contentHash: 'new-content',
      existingTrackId: 'saved-track',
      previousContentHash: 'old-content',
      resolution: 'new-track',
      tagNames: [],
    },
  ],
};

const renderReview = (resolution: 'new-track' | 'same-track') =>
  render(
    <LibraryScanReview
      active
      preview={{
        plan: { ...plan, tracks: [{ ...plan.tracks[0], resolution }] },
        fileCount: 1,
        scanErrors: [],
      }}
      scanning={false}
      applying={false}
      progress={{ processed: 1, total: 1, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{}}
      tempoByTrackId={{ 'saved-track': { bpm: 121, tpm: 484, timeSignature: '4/4' } }}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={jest.fn()}
    />,
  );

test('shows saved tempo for an existing track in scan details', async () => {
  const user = userEvent.setup();
  renderReview('same-track');

  await user.click(await screen.findByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('121 BPM · 484 TPM · 4/4');
});

test('does not attach the old track tempo to a changed path resolved as a new track', async () => {
  renderReview('new-track');

  await screen.findByRole('button', { name: 'Подробнее о треке «song.mp3»' });
  expect(screen.queryByText(/121 BPM/)).not.toBeInTheDocument();
});
