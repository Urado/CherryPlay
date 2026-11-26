import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

type MockInvokeArgs = [string, unknown?, boolean?];

const mockInvoke = jest.fn<Promise<unknown>, MockInvokeArgs>();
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

const combinedPreview = {
  plan: {
    tags: [
      { name: 'TangoTag', type: 'Танец' },
      { name: 'OtherTag', type: 'Обычный' },
    ],
    tracks: [
      {
        sourcePaths: ['C:/Folder/Tango/covered.mp3', 'C:/Folder/Other/duplicate.mp3'],
        tagNames: ['TangoTag', 'OtherTag'],
        contentHash: 'same-audio',
      },
      {
        sourcePaths: ['C:/Loose/loose.mp3'],
        tagNames: [],
        contentHash: 'loose-audio',
      },
    ],
  },
  fileCount: 3,
  scanErrors: [],
};

test('accumulates file and folder sources, retains preview on picker cancel, and applies one combined plan', async () => {
  const user = userEvent.setup();
  mockShowOpenFilesDialog.mockResolvedValueOnce([
    'C:/Folder/Tango/covered.mp3',
    'C:/Loose/loose.mp3',
  ]);
  mockShowOpenFoldersDialog.mockResolvedValueOnce(null).mockResolvedValueOnce(['C:/Folder']);
  mockInvoke.mockImplementation((channel: string) => {
    if (channel === 'library:previewImport') return Promise.resolve(combinedPreview);
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: ['C:/Loose/loose.mp3'],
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
    />,
  );

  const addFiles = screen.getByRole('button', { name: 'Добавить файлы…' });
  const addFolders = screen.getByRole('button', { name: 'Добавить папки…' });
  await user.click(addFiles);

  await screen.findByText('TangoTag');
  expect(mockShowOpenFilesDialog).toHaveBeenCalledTimes(1);
  expect(mockInvoke).toHaveBeenCalledWith(
    'library:previewImport',
    expect.objectContaining({
      sources: [
        { kind: 'file', path: 'C:/Folder/Tango/covered.mp3' },
        { kind: 'file', path: 'C:/Loose/loose.mp3' },
      ],
    }),
    false,
  );
  expect(screen.getByText('C:/Loose/loose.mp3')).toBeInTheDocument();

  const previewCallCount = mockInvoke.mock.calls.filter(
    ([channel]) => channel === 'library:previewImport',
  ).length;
  await user.click(addFolders);
  expect(mockShowOpenFoldersDialog).toHaveBeenCalledTimes(1);
  expect(
    mockInvoke.mock.calls.filter(([channel]) => channel === 'library:previewImport'),
  ).toHaveLength(previewCallCount);
  expect(screen.getByText('C:/Loose/loose.mp3')).toBeInTheDocument();

  await user.click(addFolders);
  await waitFor(() => {
    expect(
      mockInvoke.mock.calls.filter(([channel]) => channel === 'library:previewImport'),
    ).toHaveLength(previewCallCount + 1);
  });
  expect(mockInvoke).toHaveBeenLastCalledWith(
    'library:previewImport',
    expect.objectContaining({
      sources: [
        { kind: 'file', path: 'C:/Folder/Tango/covered.mp3' },
        { kind: 'file', path: 'C:/Loose/loose.mp3' },
        { kind: 'folder', path: 'C:/Folder' },
      ],
    }),
    false,
  );

  const coveredDetails = screen.getByRole('button', {
    name: 'Подробнее о треке «covered.mp3»',
  });
  await user.click(coveredDetails);
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «covered.mp3»' });
  expect(details).toHaveTextContent('C:/Folder/Tango/covered.mp3');
  expect(details).toHaveTextContent('C:/Folder/Other/duplicate.mp3');
  expect(screen.getAllByRole('button', { name: 'Подробнее о треке «covered.mp3»' })).toHaveLength(
    1,
  );

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));
  await waitFor(() => {
    const applyCalls = mockInvoke.mock.calls.filter(
      ([channel]) => channel === 'library:importFolder',
    );
    expect(applyCalls).toHaveLength(1);
    const expectedTracks: unknown = expect.arrayContaining([
      expect.objectContaining({
        contentHash: 'same-audio',
        sourcePaths: ['C:/Folder/Tango/covered.mp3', 'C:/Folder/Other/duplicate.mp3'],
        tagNames: ['TangoTag', 'OtherTag'],
      }),
      expect.objectContaining({
        contentHash: 'loose-audio',
        sourcePaths: ['C:/Loose/loose.mp3'],
        tagNames: [],
      }),
    ]);
    const expectedPlan: unknown = expect.objectContaining({ tracks: expectedTracks });
    const expectedPayload: unknown = expect.objectContaining({ plan: expectedPlan });
    expect(applyCalls[0]?.[1]).toEqual(expectedPayload);
  });
});
