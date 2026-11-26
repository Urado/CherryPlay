import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

const mockInvoke = jest.fn<Promise<unknown>, [string, unknown?, boolean?]>();
const mockShowOpenFilesDialog = jest.fn<Promise<string[] | null>, []>();
const mockShowOpenFoldersDialog = jest.fn<Promise<string[] | null>, []>();

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: (channel: string, payload?: unknown, showNotification?: boolean) =>
      mockInvoke(channel, payload, showNotification),
    on: jest.fn(() => jest.fn()),
    showOpenFilesDialog: () => mockShowOpenFilesDialog(),
    showOpenFoldersDialog: () => mockShowOpenFoldersDialog(),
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

test('completing a hosted import clears its result and returns to the source chooser', async () => {
  const user = userEvent.setup();
  const sourcePath = 'C:/Music/one.wav';
  mockShowOpenFilesDialog.mockResolvedValue([sourcePath]);
  mockInvoke.mockImplementation((channel: string) => {
    if (channel === 'library:previewImport') {
      return Promise.resolve({
        plan: {
          tags: [],
          tracks: [{ sourcePaths: [sourcePath], tagNames: [], contentHash: 'one' }],
        },
        fileCount: 1,
        scanErrors: [],
      });
    }
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: [sourcePath],
        alreadyImported: [],
        failed: [],
        snapshot: { tracks: [], tags: [], groups: [] },
      });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={() => Promise.resolve()}
      existingTagTypes={{}}
      existingTracks={[]}
      open
      onCloseWorkflow={jest.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Добавить файлы…' }));
  await screen.findByRole('button', { name: 'Импортировать' });
  await user.click(screen.getByRole('button', { name: 'Импортировать' }));

  expect(await screen.findByText('Добавлено: 1. Уже в библиотеке: 0. Ошибок: 0.')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Готово' }));

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Добавить файлы…' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Добавить папки…' })).toBeVisible();
  });
  expect(
    screen.queryByText('Добавлено: 1. Уже в библиотеке: 0. Ошибок: 0.'),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Импортировать' })).not.toBeInTheDocument();
});
