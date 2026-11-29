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

const invoke = () => jest.spyOn(ipcService, 'invoke');
const chooseFolder = () => jest.spyOn(ipcService, 'showOpenFoldersDialog');

beforeEach(() => {
  jest.clearAllMocks();
  chooseFolder().mockResolvedValue(['C:/Music']);
});

const previewPlan = {
  tags: [
    { name: 'Tango', type: 'Обычный' },
    { name: 'Slow', type: 'Обычный' },
  ],
  tracks: [
    {
      sourcePaths: ['C:/Music/Tango/Slow/song.mp3'],
      tagNames: ['Tango', 'Slow'],
    },
  ],
};

const setupImport = async (user: ReturnType<typeof userEvent.setup>) => {
  invoke().mockImplementation((channel) => {
    if (channel === 'library:previewImport')
      return Promise.resolve({ plan: previewPlan, fileCount: 1, scanErrors: [] });
    if (channel === 'library:importFolder')
      return Promise.resolve({ imported: ['track'], alreadyImported: [], failed: [] });
    return Promise.reject(new Error(`Unexpected IPC channel: ${channel}`));
  });

  render(
    <LibraryFolderImport
      disabled={false}
      onComplete={jest.fn().mockResolvedValue(undefined)}
      existingTagTypes={{}}
    />,
  );
  await user.click(screen.getByRole('button', { name: /Добавить папки…/ }));
  await screen.findByText('Аудиофайлов найдено');
};

test('keeps folder tag order when a tag checkbox is toggled', async () => {
  const user = userEvent.setup();
  await setupImport(user);
  const section = screen.getByRole('group', { name: 'Остальные теги' });
  const getTagOrder = () => {
    const checkboxes = within(section).getAllByRole('checkbox');
    return ['Tango', 'Slow'].map((name) =>
      checkboxes.indexOf(within(section).getByRole('checkbox', { name })),
    );
  };
  const initialOrder = getTagOrder();

  await user.click(within(section).getByRole('checkbox', { name: 'Tango' }));

  expect(getTagOrder()).toEqual(initialOrder);
});
