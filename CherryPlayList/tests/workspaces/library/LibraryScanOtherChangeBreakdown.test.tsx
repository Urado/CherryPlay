import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';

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
      kind: 'attach-path',
      fileRefs: ['Folder/new-path.mp3'],
      contentHash: 'saved-content',
      existingTrackId: 'saved-track',
      tagNames: [],
    },
    {
      kind: 'changed-path',
      fileRefs: ['Folder/changed-path.mp3'],
      contentHash: 'saved-content-v2',
      previousContentHash: 'old-content',
      existingTrackId: 'saved-track',
      resolution: 'same-track',
      tagNames: [],
    },
    {
      kind: 'tempo',
      fileRefs: ['Folder/tempo.mp3'],
      contentHash: 'saved-content-v3',
      existingTrackId: 'saved-track',
      tagNames: [],
    },
  ],
};

test('breaks down other changes by their actual scan change types and names each row type', async () => {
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

  const otherChanges = await screen.findByRole('region', { name: 'Другие изменения' });
  expect(within(otherChanges).getByText('Новые пути · 1')).toBeInTheDocument();
  expect(within(otherChanges).getByText('Изменённые пути · 1')).toBeInTheDocument();
  expect(within(otherChanges).getByText('BPM · 1')).toBeInTheDocument();

  expect(
    within(otherChanges).getByRole('button', { name: 'Подробнее о треке «new-path.mp3»' }),
  ).toHaveAccessibleDescription('Новый путь');
  expect(
    within(otherChanges).getByRole('button', { name: 'Подробнее о треке «changed-path.mp3»' }),
  ).toHaveAccessibleDescription('Изменён путь');
  expect(
    within(otherChanges).getByRole('button', { name: 'Подробнее о треке «tempo.mp3»' }),
  ).toHaveAccessibleDescription('BPM');
});
