import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryScanReview } from '../../../src/workspaces/library/LibraryScanReview';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

test('removing one BPM proposal leaves the other in the applied scan', async () => {
  const onApply = jest.fn();
  render(
    <LibraryScanReview
      active
      preview={{
        fileCount: 2,
        scanErrors: [],
        plan: {
          tags: [],
          tracks: ['one', 'two'].map((name) => ({
            kind: 'new-track' as const,
            fileRefs: [name + '.wav'],
            contentHash: name,
            tagNames: [],
            tempoCandidates: [{ bpm: 123, timeSignature: '4/4' }],
          })),
        },
      }}
      scanning={false}
      applying={false}
      progress={{ processed: 0, total: 0, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{}}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={onApply}
    />,
  );

  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Отключить BPM для трека «one.wav»' }),
  );
  await user.click(screen.getByRole('button', { name: 'Применить' }));
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({
      tracks: [
        expect.objectContaining({ contentHash: 'one', tempoCandidates: undefined }),
        expect.objectContaining({
          contentHash: 'two',
          tempoCandidates: [{ bpm: 123, timeSignature: '4/4' }],
        }),
      ],
    }),
  );
});
