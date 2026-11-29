import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: { invoke: jest.fn(), on: jest.fn(() => jest.fn()), showOpenFoldersDialog: jest.fn() },
}));
jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

test('uses typed chips to classify a folder suggestion and add shared tags to the import', async () => {
  const ipc = jest.mocked(ipcService);
  ipc.showOpenFoldersDialog.mockResolvedValue(['C:/Import']);
  ipc.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport') {
      return Promise.resolve({
        fileCount: 2,
        scanErrors: [],
        plan: {
          tags: [
            { name: 'Swing', type: 'Обычный' },
            { name: 'Tango', type: 'Танец' },
            { name: 'Saved', type: 'Обычный' },
          ],
          tracks: [
            { sourcePaths: ['C:/Import/a.wav'], contentHash: 'a', tagNames: ['Swing', 'Tango'] },
            { sourcePaths: ['C:/Import/b.wav'], contentHash: 'b', tagNames: ['Saved'] },
          ],
        },
      });
    }
    if (channel === 'library:importFolder') {
      return Promise.resolve({ imported: ['a', 'b'], alreadyImported: [], failed: [] });
    }
    return Promise.reject(new Error('Unexpected channel: ' + channel));
  });
  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn()}
      existingTagTypes={{ Saved: 'general' }}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Добавить папки…' }));

  const dances = await screen.findByRole('group', { name: 'Танцы' });
  const general = screen.getByRole('group', { name: 'Остальные теги' });
  const swing = within(general).getByRole('checkbox', { name: 'Swing' });
  expect(within(dances).getByRole('checkbox', { name: 'Tango' })).toBeChecked();
  await user.click(swing);
  expect(swing).not.toBeChecked();

  const data = new Map<string, string>();
  const dataTransfer = {
    get types() {
      return [...data.keys()];
    },
    setData: (type: string, value: string) => data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
  };
  fireEvent.dragStart(swing, { dataTransfer });
  fireEvent.dragOver(dances, { dataTransfer });
  fireEvent.drop(dances, { dataTransfer });
  expect(within(general).queryByRole('checkbox', { name: 'Swing' })).not.toBeInTheDocument();
  const movedSwing = within(dances).getByRole('checkbox', { name: 'Swing' });
  expect(movedSwing).not.toBeChecked();
  await user.click(movedSwing);

  await user.click(within(dances).getByRole('button', { name: 'Добавить танец' }));
  const input = within(dances).getByRole('combobox');
  await user.type(input, 'Waltz');
  await user.click(within(dances).getByRole('button', { name: 'Добавить «Waltz»' }));
  expect(within(dances).getByRole('checkbox', { name: 'Waltz' })).toBeChecked();
  expect(input).toHaveFocus();
  await user.click(within(dances).getByRole('checkbox', { name: 'Waltz' }));
  expect(within(dances).getByRole('checkbox', { name: 'Waltz' })).not.toBeChecked();
  await user.click(within(dances).getByRole('checkbox', { name: 'Waltz' }));

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await waitFor(() => {
    const call = ipc.invoke.mock.calls.find(([channel]) => channel === 'library:importFolder');
    expect(call?.[1]).toMatchObject({
      plan: {
        tags: [
          { name: 'Swing', type: 'Танец' },
          { name: 'Tango', type: 'Танец' },
          { name: 'Saved', type: 'Обычный' },
          { name: 'Waltz', type: 'Танец' },
        ],
        tracks: [
          { contentHash: 'a', tagNames: ['Swing', 'Tango', 'Waltz'] },
          { contentHash: 'b', tagNames: ['Saved', 'Waltz'] },
        ],
      },
    });
  });
});
