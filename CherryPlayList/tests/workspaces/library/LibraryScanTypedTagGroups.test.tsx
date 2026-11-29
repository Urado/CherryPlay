import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryScanReview } from '../../../src/workspaces/library/LibraryScanReview';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
  }),
}));

test('edits scan proposals and common tags in typed groups while retaining their assignment scope', async () => {
  const onApply = jest.fn();
  render(
    <LibraryScanReview
      active
      scanning={false}
      applying={false}
      progress={{ processed: 2, total: 2, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{ Saved: 'general' }}
      preview={{
        fileCount: 2,
        scanErrors: [],
        plan: {
          tags: [
            { name: 'Swing', type: 'Обычный' },
            { name: 'Tango', type: 'Танец' },
          ],
          tracks: [
            { kind: 'new-track', fileRefs: ['a.mp3'], contentHash: 'a', tagNames: ['Swing'] },
            { kind: 'new-track', fileRefs: ['b.mp3'], contentHash: 'b', tagNames: ['Tango'] },
          ],
        },
      }}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={onApply}
    />,
  );
  const user = userEvent.setup();
  const dances = await screen.findByRole('group', { name: 'Танцы' });
  const general = screen.getByRole('group', { name: 'Остальные теги' });
  expect(within(dances).getByRole('checkbox', { name: 'Tango' })).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Отключить все предложения' }));
  const swing = within(general).getByRole('checkbox', { name: 'Swing' });
  expect(swing).not.toBeChecked();
  swing.focus();
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
  const movedSwing = within(dances).getByRole('checkbox', { name: 'Swing' });
  expect(movedSwing).not.toBeChecked();
  await user.click(movedSwing);

  await user.click(within(general).getByRole('button', { name: 'Добавить тег' }));
  const generalInput = within(general).getByRole('combobox');
  await user.type(generalInput, 'Sa');
  await user.click(screen.getByRole('option', { name: 'Saved' }));
  expect(within(general).getByRole('checkbox', { name: 'Saved' })).toBeChecked();
  expect(generalInput).toHaveFocus();

  await user.click(within(dances).getByRole('button', { name: 'Добавить танец' }));
  await user.type(within(dances).getByRole('combobox'), 'Waltz');
  await user.click(within(dances).getByRole('button', { name: 'Добавить «Waltz»' }));
  const waltz = within(dances).getByRole('checkbox', { name: 'Waltz' });
  expect(waltz).toBeChecked();
  await user.click(waltz);
  expect(waltz).not.toBeChecked();
  await user.click(waltz);

  await user.click(screen.getByRole('button', { name: 'Применить' }));
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({
      tags: [
        { name: 'Swing', type: 'Танец' },
        { name: 'Saved', type: 'Обычный' },
        { name: 'Waltz', type: 'Танец' },
      ],
      tracks: [
        {
          kind: 'new-track',
          fileRefs: ['a.mp3'],
          contentHash: 'a',
          tagNames: ['Swing', 'Saved', 'Waltz'],
        },
        { kind: 'new-track', fileRefs: ['b.mp3'], contentHash: 'b', tagNames: ['Saved', 'Waltz'] },
      ],
    }),
  );
});
