import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showOpenFilesDialog: jest.fn(),
  },
}));
jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

test('import results use expandable sections and allow editing a tag for only one track', async () => {
  const ipc = jest.mocked(ipcService);
  ipc.showOpenFilesDialog.mockResolvedValue(['C:/Import/one.wav', 'C:/Import/two.wav']);
  ipc.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return Promise.resolve({
        fileCount: 2,
        scanErrors: [],
        plan: {
          tags: [{ name: 'Swing', type: 'Обычный' }],
          tracks: ['one', 'two'].map((name) => ({
            sourcePaths: ['C:/Import/' + name + '.wav'],
            contentHash: name,
            tagNames: ['Swing'],
          })),
        },
      });
    if (channel === 'library:importFolder')
      return Promise.resolve({
        imported: ['one', 'two'],
        alreadyImported: [],
        failed: [],
        snapshot: {},
      });
    return Promise.reject(new Error('Unexpected channel: ' + channel));
  });
  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={() => Promise.resolve()}
      existingTagTypes={{}}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Добавить файлы…' }));
  const section = await screen.findByRole('region', { name: 'Новые треки' });
  const sectionButton = within(section).getByRole('button', { name: 'Новые треки · 2' });
  await user.click(sectionButton);
  expect(
    within(section).queryByRole('button', { name: 'Подробнее о треке «one.wav»' }),
  ).not.toBeInTheDocument();
  await user.click(sectionButton);
  await user.click(within(section).getByRole('button', { name: 'Подробнее о треке «one.wav»' }));
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «one.wav»' });
  await user.click(within(details).getByRole('button', { name: 'Снять тег «Swing» с версии' }));
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));
  await waitFor(() => {
    const call = ipc.invoke.mock.calls.find(([channel]) => channel === 'library:importFolder');
    expect(call?.[1]).toMatchObject({
      plan: {
        tracks: [
          { contentHash: 'one', tagNames: [] },
          { contentHash: 'two', tagNames: ['Swing'] },
        ],
      },
    });
  });
});
