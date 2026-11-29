import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { useSettingsStore } from '../../../src/shared/stores/settingsStore';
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

test('import requests BPM during preview and excludes a removed proposal from the import', async () => {
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(true);
  const ipc = jest.mocked(ipcService);
  ipc.showOpenFilesDialog.mockResolvedValue(['C:/Music/one.wav', 'C:/Music/two.wav']);
  ipc.invoke.mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return Promise.resolve({
        fileCount: 2,
        scanErrors: [],
        plan: {
          tags: [],
          tracks: ['one', 'two'].map((name) => ({
            sourcePaths: ['C:/Music/' + name + '.wav'],
            contentHash: name,
            tagNames: [],
            tempoCandidates: [{ bpm: 123, timeSignature: '4/4' }],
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
  await user.click(
    await screen.findByRole('button', { name: 'Отключить BPM для трека «one.wav»' }),
  );
  await user.click(screen.getByRole('button', { name: 'Импортировать', exact: true }));
  await waitFor(() => {
    const previewCall = ipc.invoke.mock.calls.find(
      ([channel]) => channel === 'library:previewImport',
    );
    expect(previewCall?.[1]).toMatchObject({ analyzeBpm: true });
  });
  const importCall = ipc.invoke.mock.calls.find(([channel]) => channel === 'library:importFolder');
  expect(importCall?.[1]).toMatchObject({
    plan: {
      tracks: [
        { contentHash: 'one', tempoCandidates: undefined },
        { contentHash: 'two', tempoCandidates: [{ bpm: 123, timeSignature: '4/4' }] },
      ],
    },
  });
  expect(ipc.invoke.mock.calls.some(([channel]) => channel === 'library:analyzeMissingBpm')).toBe(
    false,
  );
  useSettingsStore.getState().setLibraryAutoAnalyzeBpm(false);
});
