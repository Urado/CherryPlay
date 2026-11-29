import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryFolderImport } from '../../../src/workspaces/library/LibraryFolderImport';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
    showFolderDialog: jest.fn(),
  },
}));

const snapshot = {
  tracks: [
    {
      id: 'missing-bpm',
      fileRef: 'C:/Music/No BPM.mp3',
      sourceRef: 'C:/Music/No BPM.mp3',
      sourceRefs: ['C:/Music/No BPM.mp3'],
      tagIds: [],
      bpm: undefined,
      timeSignature: '4/4',
    },
  ],
  tags: [],
  groups: [],
};

const renderImportStart = () => {
  useLibraryStore.setState({
    snapshot,
    ready: true,
    selectedTrackId: 'missing-bpm',
    busy: false,
    workflowLocked: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
  return render(
    <LibraryFolderImport
      disabled={false}
      onComplete={() => Promise.resolve()}
      existingTagTypes={{}}
      existingTracks={[
        {
          id: 'missing-bpm',
          sourceRef: 'C:/Music/No BPM.mp3',
          sourceRefs: ['C:/Music/No BPM.mp3'],
          tags: [],
        },
      ]}
    />,
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  useLibraryStore.setState({ workflowLocked: false });
});

test('offers manual missing-BPM analysis and the automatic BPM preference on the import start screen', () => {
  renderImportStart();

  expect(screen.getByRole('button', { name: 'Определить BPM для треков без BPM' })).toBeEnabled();
  expect(
    screen.getByRole('checkbox', { name: 'Автоматически определять BPM' }),
  ).toBeInTheDocument();
});

test('manual missing-BPM analysis shows progress, can be cancelled, and exposes detailed failures', async () => {
  const user = userEvent.setup();
  let publishProgress: ((value: unknown) => void) | undefined;
  let resolveAnalysis!: () => void;
  jest.mocked(ipcService).on.mockImplementation((channel, listener) => {
    if (channel === 'library:bpmAnalysisProgress') publishProgress = listener;
    return jest.fn();
  });
  jest.mocked(ipcService).invoke.mockImplementation((channel) => {
    if (channel === 'library:analyzeMissingBpm')
      return new Promise((resolve) => {
        resolveAnalysis = () =>
          resolve({
            snapshot,
            analyzed: 1,
            errors: [
              {
                trackId: 'missing-bpm',
                path: 'C:/Music/No BPM.mp3',
                error: 'Файл повреждён',
              },
            ],
            cancelled: false,
          });
      });
    if (channel === 'library:cancelBpmAnalysis') return Promise.resolve({ cancelled: true });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  renderImportStart();

  await user.click(screen.getByRole('button', { name: 'Определить BPM для треков без BPM' }));
  expect(
    await screen.findByRole('button', { name: 'Отменить определение BPM' }),
  ).toBeInTheDocument();

  const request = jest
    .mocked(ipcService)
    .invoke.mock.calls.find(([channel]) => channel === 'library:analyzeMissingBpm');
  const payload = request?.[1];
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('jobId' in payload) ||
    typeof payload.jobId !== 'string'
  )
    throw new Error('Expected a BPM analysis job identifier');

  act(() => {
    publishProgress?.({
      jobId: payload.jobId,
      completed: 1,
      total: 3,
      trackId: 'missing-bpm',
      path: 'C:/Music/No BPM.mp3',
    });
  });
  expect(await screen.findByRole('progressbar', { name: 'Прогресс определения BPM' })).toHaveValue(
    1,
  );
  expect(screen.getByText('C:/Music/No BPM.mp3')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Отменить определение BPM' }));
  expect(jest.mocked(ipcService).invoke.mock.calls).toContainEqual([
    'library:cancelBpmAnalysis',
    { jobId: payload.jobId },
    false,
  ]);
  await act(async () => {
    await Promise.resolve();
    resolveAnalysis();
  });
  await waitFor(() => {
    expect(screen.getByText(/1 трек обработан/)).toBeInTheDocument();
  });
  expect(screen.getByText('C:/Music/No BPM.mp3: Файл повреждён')).toBeInTheDocument();
});
