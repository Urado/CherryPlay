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

  const row = screen.getByRole('button', { name: '— — song.mp3 —' });
  expect(row).toHaveClass('list-row', 'library-track-row');
  expect(screen.getByText('song.mp3')).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: 'Предпрослушать' })).toBeEnabled();
  expect(within(row).queryAllByRole('checkbox')).toHaveLength(0);
  expect(screen.getByRole('checkbox', { name: 'Slow' })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  expect(within(details).getByRole('radio', { name: 'Новый трек' })).toBeChecked();
  expect(within(details).getByRole('radio', { name: 'Тот же трек' })).toBeInTheDocument();
  expect(within(details).getByRole('button', { name: 'Добавить тег к треку' })).toBeInTheDocument();

  await user.click(within(details).getByRole('button', { name: 'Снять тег «Slow» с версии' }));
  const detailsToggle = screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' });
  if (detailsToggle.getAttribute('aria-expanded') !== 'true') await user.click(detailsToggle);
  const updatedDetails = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  await user.click(within(updatedDetails).getByRole('button', { name: 'Добавить тег к треку' }));
  await user.type(within(updatedDetails).getByRole('combobox'), 'Sl');
  await user.click(screen.getByRole('option', { name: 'Slow' }));
  await user.click(screen.getByRole('button', { name: 'Применить' }));

  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({
      tracks: [expect.objectContaining({ resolution: 'new-track', tagNames: ['Slow'] })],
    }),
  );
});
