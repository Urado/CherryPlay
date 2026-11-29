import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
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

test('completing a hosted import clears its result and closes the workflow', async () => {
  const user = userEvent.setup();
  const onCloseWorkflow = jest.fn();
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
        summary: {
          newRecords: 1,
          updatedRecords: 0,
          unchangedRecords: 0,
          failedSourcePaths: 0,
        },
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
      onCloseWorkflow={onCloseWorkflow}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Добавить файлы…' }));
  await screen.findByRole('button', { name: 'Импортировать' });
  await user.click(screen.getByRole('button', { name: 'Импортировать' }));

  const resultSummary =
    'Добавлено записей: 1. Обновлено записей: 0. Без изменений: 0. Путей с ошибками: 0.';
  expect(await screen.findByText(resultSummary)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Готово' }));

  expect(onCloseWorkflow).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(resultSummary)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Импортировать' })).not.toBeInTheDocument();
});
