import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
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
  tags: [{ name: 'Slow', type: 'general' }],
  tracks: [
    {
      kind: 'changed-path',
      fileRefs: ['Slow/song.mp3'],
      contentHash: 'content-hash',
      existingTrackId: 'track-1',
      previousContentHash: 'old-content-hash',
      resolution: 'new-track',
      tagNames: ['Slow'],
    },
  ],
};

test('keeps scan review in one standard track row with editable tags and resolution choices', async () => {
  const onApply = jest.fn();
  const user = userEvent.setup();
  render(
    <LibraryScanReview
      active
      preview={{
        plan,
        fileCount: 1,
        scanErrors: [],
        playablePathsByFileRef: { 'Slow/song.mp3': 'C:/Music/Slow/song.mp3' },
      }}
      scanning={false}
      applying={false}
      progress={{ processed: 1, total: 1, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{ Slow: 'general' }}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={onApply}
    />,
  );

  expect(screen.getByRole('button', { name: /song.mp3/ })).toHaveClass(
    'list-row',
    'library-track-row',
  );
  expect(screen.getByText('song.mp3')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Предпрослушать' })).toBeEnabled();
  expect(screen.getByRole('radio', { name: 'Новый трек' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Тот же трек' })).toBeInTheDocument();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Добавить тег к треку' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Снять тег «Slow» с версии' }));
  await user.click(screen.getByRole('button', { name: 'Добавить тег к треку' }));
  await user.click(within(screen.getByRole('group', { name: 'Обычный' })).getByLabelText('Slow'));
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({
      tracks: [expect.objectContaining({ resolution: 'new-track', tagNames: ['Slow'] })],
    }),
  );
});
