import '@testing-library/jest-dom';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';

import { renderInLibraryApplication } from './libraryTestApplication';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    showOpenFileDialog: jest.fn(),
    showFolderDialog: jest.fn(),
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

const invoke = () => jest.spyOn(ipcService, 'invoke');
const on = () => jest.spyOn(ipcService, 'on');
const emptySnapshot = { tracks: [], tags: [], groups: [] };

const hasJobId = (value: unknown): value is { jobId: string } =>
  typeof value === 'object' &&
  value !== null &&
  'jobId' in value &&
  typeof value.jobId === 'string';

const hasChannelCall = (channel: string, matchesPayload: (payload: unknown) => boolean) =>
  invoke().mock.calls.some(
    ([calledChannel, payload]) => calledChannel === channel && matchesPayload(payload),
  );

const expectWorkflowWindow = (content: HTMLElement) => {
  const workflowWindow = screen.getByRole('region', {
    name: 'Импорт и сканирование медиатеки',
  });
  expect(workflowWindow).toContainElement(content);
};

const scanPlan = {
  tags: [
    { name: 'Music', type: 'Обычный' },
    { name: 'Tango', type: 'Обычный' },
    { name: 'NewGenre', type: 'Обычный' },
  ],
  tracks: [
    {
      kind: 'changed-path',
      fileRefs: ['Tango/NewGenre/song.mp3'],
      contentHash: 'sha256:new',
      previousContentHash: 'sha256:old',
      existingTrackId: 'existing-track',
      resolution: 'new-track',
      tagNames: ['NewGenre'],
    },
  ],
};

const makeSnapshot = (resolvedFilePath?: string | null) => ({
  tracks: [
    {
      id: 'existing-track',
      fileRef: 'Tango/NewGenre/song.mp3',
      fileRefs: ['Tango/NewGenre/song.mp3'],
      contentHash: 'sha256:new',
      resolvedFilePath,
      tagIds: [],
      bpm: 120,
    },
  ],
  tags: [],
  groups: [],
});

const resetStore = () => {
  useLibraryStore.setState({
    snapshot: emptySnapshot,
    ready: false,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    libraryDirectory: null,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
  });
};

const setupIpc = (status: 'created' | 'already-exists' = 'already-exists') => {
  invoke().mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog')
      return Promise.resolve({
        status,
        selectedDirectory: 'C:/Music',
        snapshot: emptySnapshot,
      });
    if (channel === 'library:getSnapshot') return Promise.resolve(emptySnapshot);
    if (channel === 'library:previewScan')
      return Promise.resolve({ plan: scanPlan, fileCount: 1, scanErrors: [] });
    if (channel === 'library:applyScan')
      return Promise.resolve({ snapshot: makeSnapshot('C:/Music/Tango/NewGenre/song.mp3') });
    if (channel === 'library:cancelScan') return Promise.resolve({ cancelled: true });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  resetStore();
});

test('previews the root automatically when a new library is created', async () => {
  setupIpc('created');
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));

  await waitFor(() => {
    expect(hasChannelCall('library:previewScan', hasJobId)).toBe(true);
  });
  const reviewPanel = await screen.findByRole('region', { name: 'Проверка изменений' });
  expectWorkflowWindow(reviewPanel);
  await user.click(screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  expect(screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' })).toHaveTextContent(
    'Tango/NewGenre/song.mp3',
  );
});

test('renders scan preview inside the shared workflow window', async () => {
  setupIpc('created');
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  const reviewPanel = await screen.findByRole('region', { name: 'Проверка изменений' });
  expectWorkflowWindow(reviewPanel);
  await user.click(screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  expect(screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' })).toHaveTextContent(
    'Tango/NewGenre/song.mp3',
  );
});

test('keeps existing catalogs unchanged until manual rescan is requested', async () => {
  setupIpc('already-exists');
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  await screen.findByRole('button', { name: 'Пересканировать' });

  expect(hasChannelCall('library:previewScan', () => true)).toBe(false);
  await user.click(screen.getByRole('button', { name: 'Пересканировать' }));

  await waitFor(() => {
    expect(hasChannelCall('library:previewScan', hasJobId)).toBe(true);
  });
  const reviewPanel = await screen.findByRole('region', { name: 'Проверка изменений' });
  expectWorkflowWindow(reviewPanel);
});

test('cancel closes the preview without applying scan changes', async () => {
  setupIpc('created');
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  await screen.findByRole('region', { name: 'Проверка изменений' });
  await user.click(screen.getByRole('button', { name: 'Отмена' }));

  expect(invoke()).not.toHaveBeenCalledWith('library:applyScan', expect.anything());
  expect(screen.queryByRole('region', { name: 'Проверка изменений' })).not.toBeInTheDocument();
});

test('applies only selected folder tags and the chosen conflict resolution', async () => {
  setupIpc('already-exists');
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');

  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  await user.click(await screen.findByRole('button', { name: 'Пересканировать' }));
  await screen.findByRole('region', { name: 'Проверка изменений' });

  const newGenre = screen.getByRole('checkbox', { name: /NewGenre/ });
  expect(newGenre).toBeChecked();
  await user.click(newGenre);
  await user.click(screen.getByRole('button', { name: 'Подробнее о треке «song.mp3»' }));
  const details = screen.getByRole('dialog', { name: 'Сведения о треке «song.mp3»' });
  await user.click(within(details).getByRole('radio', { name: /тот же трек/i }));
  expect(hasChannelCall('library:applyScan', () => true)).toBe(false);
  await user.click(screen.getByRole('button', { name: /применить/i }));

  await waitFor(() => {
    const applyCall = invoke().mock.calls.find(([channel]) => channel === 'library:applyScan');
    const payload = applyCall?.[1];
    if (typeof payload !== 'object' || payload === null || !('plan' in payload))
      throw new Error('Expected an applied scan plan');
    expect(payload.plan).toEqual(
      expect.objectContaining({
        tracks: [
          expect.objectContaining({
            kind: 'changed-path',
            resolution: 'same-track',
            tagNames: [],
          }),
        ],
      }),
    );
  });
});

test('shows scan progress and lets the user cancel the active scan', async () => {
  let publishProgress: ((value: unknown) => void) | undefined;
  on().mockImplementation((channel, listener) => {
    if (channel === 'library:scanProgress') publishProgress = listener;
    return jest.fn();
  });
  let rejectPreview!: (reason: DOMException) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog')
      return Promise.resolve({
        status: 'already-exists',
        selectedDirectory: 'C:/Music',
        snapshot: emptySnapshot,
      });
    if (channel === 'library:getSnapshot') return Promise.resolve(emptySnapshot);
    if (channel === 'library:previewScan')
      return new Promise((_resolve, reject) => {
        rejectPreview = reject;
      });
    if (channel === 'library:cancelScan') {
      rejectPreview(new DOMException('Scan cancelled', 'AbortError'));
      return Promise.resolve({ cancelled: true });
    }
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });
  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');
  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  const rescan = await screen.findByRole('button', { name: 'Пересканировать' });
  await user.click(rescan);
  await screen.findByRole('progressbar');
  expectWorkflowWindow(screen.getByRole('region', { name: 'Сканирование библиотеки' }));

  const previewCall = invoke().mock.calls.find(([channel]) => channel === 'library:previewScan');
  const payload = previewCall?.[1];
  if (!hasJobId(payload)) throw new Error('Expected scan to have a job identifier');
  act(() => {
    publishProgress?.({
      jobId: payload.jobId,
      processed: 1,
      total: 2,
      currentPath: 'Tango/song.mp3',
    });
  });

  expect(await screen.findByRole('progressbar', { name: 'Поиск аудиофайлов' })).toHaveValue(1);
  await user.click(screen.getByRole('button', { name: /отменить сканирование/i }));
  await waitFor(() => {
    expect(
      hasChannelCall(
        'library:cancelScan',
        (cancelPayload) => hasJobId(cancelPayload) && cancelPayload.jobId === payload.jobId,
      ),
    ).toBe(true);
  });
  expect(invoke()).not.toHaveBeenCalledWith('library:applyScan', expect.anything());
});

test('keeps the review open while applying a scan', async () => {
  let resolveApply!: (value: unknown) => void;
  invoke().mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog')
      return Promise.resolve({
        status: 'already-exists',
        selectedDirectory: 'C:/Music',
        snapshot: emptySnapshot,
      });
    if (channel === 'library:getSnapshot') return Promise.resolve(emptySnapshot);
    if (channel === 'library:previewScan')
      return Promise.resolve({ plan: scanPlan, fileCount: 1, scanErrors: [] });
    if (channel === 'library:applyScan')
      return new Promise((resolve) => {
        resolveApply = resolve;
      });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  const user = userEvent.setup();
  renderInLibraryApplication('library', 'catalog');
  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));
  await user.click(await screen.findByRole('button', { name: 'Пересканировать' }));
  await screen.findByRole('region', { name: 'Проверка изменений' });
  const applyButton = screen.getByRole('button', { name: /применить/i });
  await user.click(applyButton);
  expect(applyButton).toBeDisabled();

  expect(screen.getByRole('region', { name: 'Проверка изменений' })).toBeInTheDocument();
  expect(applyButton).toBeDisabled();

  act(() => {
    resolveApply({ snapshot: makeSnapshot('C:/Music/Tango/NewGenre/song.mp3') });
  });
  await waitFor(() =>
    expect(screen.queryByRole('region', { name: 'Проверка изменений' })).not.toBeInTheDocument(),
  );
});
