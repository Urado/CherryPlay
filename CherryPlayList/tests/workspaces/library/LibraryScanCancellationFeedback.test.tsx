import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useState } from 'react';

import type {
  LibraryWorkflowMode,
  LibraryWorkflowWindowControls,
} from '../../../src/app/components/LibraryWorkflowWindowHost';
import { NotificationContainer } from '../../../src/shared/components/NotificationContainer';
import { useUIStore } from '../../../src/shared/stores/uiStore';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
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

const preview = {
  plan: {
    tags: [],
    tracks: [
      {
        kind: 'new-track' as const,
        fileRefs: ['song.mp3'],
        contentHash: 'song-content',
        tagNames: [],
      },
    ],
  },
  fileCount: 1,
  scanErrors: [],
};

const Harness: React.FC = () => {
  const [mode, setMode] = useState<LibraryWorkflowMode | null>('scan');
  const [returnedToIdle, setReturnedToIdle] = useState(false);
  const controls: LibraryWorkflowWindowControls = {
    onClose: jest.fn(),
    onOpenMode: jest.fn(() => true),
    onReturnToIdle: () => {
      setReturnedToIdle(true);
      setMode(null);
    },
    onModeLockChange: jest.fn(),
  };

  return (
    <>
      <LibraryWorkflowContent mode={mode} workspaceId="library" controls={controls} />
      <NotificationContainer />
      {returnedToIdle && <p>Операции библиотеки</p>}
    </>
  );
};

beforeEach(() => {
  useUIStore.setState({ notifications: [] });
  useLibraryStore.setState({
    ready: true,
    busy: false,
    workflowLocked: false,
    snapshot: { tracks: [], tags: [], groups: [] },
    tagTypesByName: {},
    previewScan: jest.fn().mockResolvedValue(preview),
    applyScan: jest.fn().mockResolvedValue(undefined),
    cancelScan: jest.fn().mockResolvedValue({ cancelled: true }),
    setWorkflowLocked: jest.fn(),
  });
});

test('canceling a populated preview returns to idle without applying and shows a concise note', async () => {
  const applyScan = jest.mocked(useLibraryStore.getState().applyScan);
  render(<Harness />);

  expect(await screen.findByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));

  expect(await screen.findByText('Операции библиотеки')).toBeInTheDocument();
  expect(applyScan).not.toHaveBeenCalled();
  expect(await screen.findByText('Предпросмотр отменён. Изменения не применены.')).toBeVisible();
});

test('canceling while scanning shows distinct cancellation feedback', async () => {
  let rejectPreview: ((reason: DOMException) => void) | undefined;
  useLibraryStore.setState({
    previewScan: jest.fn(
      () =>
        new Promise((_, reject) => {
          rejectPreview = reject;
        }),
    ),
    cancelScan: jest.fn().mockImplementation(() => {
      rejectPreview?.(new DOMException('Cancelled', 'AbortError'));
      return Promise.resolve({ cancelled: true });
    }),
  });

  render(<Harness />);
  expect(
    await screen.findByRole('heading', { name: 'Сканирование библиотеки' }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Отменить сканирование' }));

  expect(await screen.findByText('Сканирование отменено.')).toBeVisible();
  await waitFor(() =>
    expect(
      screen.queryByRole('heading', { name: 'Сканирование библиотеки' }),
    ).not.toBeInTheDocument(),
  );
});
