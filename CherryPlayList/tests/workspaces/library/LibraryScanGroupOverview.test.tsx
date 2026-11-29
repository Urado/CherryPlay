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
  tags: [{ name: 'FreshTag', type: 'general' }],
  tracks: [
    {
      kind: 'new-track',
      fileRefs: ['New/one.mp3'],
      contentHash: 'new-one',
      tagNames: ['FreshTag'],
    },
    {
      kind: 'new-track',
      fileRefs: ['New/two.mp3'],
      contentHash: 'new-two',
      tagNames: ['FreshTag'],
    },
    {
      kind: 'attach-path',
      fileRefs: ['Existing/attached.mp3'],
      contentHash: 'saved-track',
      existingTrackId: 'saved-track',
      tagNames: ['FreshTag'],
    },
  ],
};

test('offers a counted overview that opens and focuses a collapsed change group', async () => {
  const user = userEvent.setup();

  render(
    <LibraryScanReview
      active
      preview={{ plan, fileCount: 3, scanErrors: [], playablePathsByFileRef: {} }}
      scanning={false}
      applying={false}
      progress={{ processed: 3, total: 3, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{}}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={jest.fn()}
    />,
  );

  const overview = await screen.findByRole('region', { name: 'Группы изменений' });
  const newGroupLink = within(overview).getByRole('button', {
    name: 'Перейти к группе «Новые треки» · 2',
  });
  const updatedGroupLink = within(overview).getByRole('button', {
    name: 'Перейти к группе «Новые теги для существующих треков» · 1',
  });

  expect(newGroupLink).toBeInTheDocument();
  expect(updatedGroupLink).toBeInTheDocument();

  const newGroup = screen.getByRole('region', { name: 'Новые треки' });
  const heading = within(newGroup).getByRole('button', { name: /Новые треки/ });
  await user.click(heading);
  expect(heading).toHaveAttribute('aria-expanded', 'false');

  await user.click(newGroupLink);

  expect(heading).toHaveAttribute('aria-expanded', 'true');
  expect(heading).toHaveFocus();
  expect(
    within(newGroup).getByRole('button', { name: 'Подробнее о треке «one.mp3»' }),
  ).toBeVisible();
});
