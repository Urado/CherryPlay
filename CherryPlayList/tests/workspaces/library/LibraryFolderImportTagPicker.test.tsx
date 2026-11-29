import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    showOpenFoldersDialog: jest.fn(),
    on: jest.fn(() => jest.fn()),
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

const folderPlan = {
  tags: [
    { name: 'Кросс', type: 'Обычный' },
    { name: 'Танго', type: 'Обычный' },
  ],
  tracks: [
    {
      sourcePaths: ['C:/Music/Кросс/Танго/song.mp3'],
      tagNames: ['Кросс', 'Танго'],
      contentHash: 'track-hash',
    },
  ],
};

interface FolderImportPayload {
  plan: {
    tracks: Array<{ tagNames: string[] }>;
  };
}

const isFolderImportPayload = (value: unknown): value is FolderImportPayload => {
  if (!value || typeof value !== 'object' || !('plan' in value)) return false;
  const plan = value.plan;
  if (!plan || typeof plan !== 'object' || !('tracks' in plan) || !Array.isArray(plan.tracks)) {
    return false;
  }
  return plan.tracks.every(
    (track: unknown) =>
      typeof track === 'object' &&
      track !== null &&
      'tagNames' in track &&
      Array.isArray(track.tagNames) &&
      track.tagNames.every((tag: unknown) => typeof tag === 'string'),
  );
};

test('folder tag checkboxes control the plan passed to folder import', async () => {
  const user = userEvent.setup();
  const onComplete = jest.fn().mockResolvedValue(undefined);
  jest.mocked(ipcService).showOpenFoldersDialog.mockResolvedValue(['C:/Music/Кросс']);
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport') {
      return Promise.resolve({ plan: folderPlan, fileCount: 1, scanErrors: [] });
    }
    if (channel === 'library:importFolder') {
      return Promise.resolve({
        imported: ['track-hash'],
        alreadyImported: [],
        failed: [],
        snapshot: {},
      });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(<LibraryFolderImport disabled={false} onComplete={onComplete} existingTagTypes={{}} />);
  await user.click(await screen.findByRole('button', { name: 'Добавить папки…' }));
  await screen.findByText('Записей после объединения копий');

  const folderTagOptions = screen.getByRole('group', { name: 'Остальные теги' });
  const tangoOption = within(folderTagOptions).getByRole('checkbox', { name: 'Танго' });
  expect(tangoOption).toBeChecked();
  await user.click(tangoOption);
  expect(tangoOption).not.toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Импортировать' }));

  const importCall = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:importFolder');
  const importPayload = importCall?.[1];
  expect(isFolderImportPayload(importPayload)).toBe(true);
  if (!isFolderImportPayload(importPayload)) {
    throw new Error('Expected the selected folder import plan');
  }
  expect(importPayload.plan.tracks[0]?.tagNames).toEqual(['Кросс']);
  expect(onComplete).toHaveBeenCalledTimes(1);
});
