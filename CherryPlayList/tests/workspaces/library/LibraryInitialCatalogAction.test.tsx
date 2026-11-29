import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ipcService } from '../../../src/shared/services/ipcService';

import { renderInLibraryApplication } from './libraryTestApplication';

jest.mock('../../../src/shared/services/ipcService', () => ({
  ipcService: {
    invoke: jest.fn(),
    on: jest.fn(() => jest.fn()),
  },
}));

test('opens the folder picker from the catalog and starts the first scan after selection', async () => {
  const snapshot = { tracks: [], tags: [], groups: [] };
  const user = userEvent.setup();
  const mockIpc = jest.mocked(ipcService);
  mockIpc.invoke.mockImplementation((channel) => {
    if (channel === 'library:chooseCatalog') {
      return Promise.resolve({ status: 'created', selectedDirectory: 'C:/Music', snapshot });
    }
    if (channel === 'library:getSnapshot') return Promise.resolve(snapshot);
    if (channel === 'library:previewScan') {
      return Promise.resolve({ fileCount: 0, scanErrors: [], plan: { tracks: [], tags: [] } });
    }
    return Promise.reject(new Error('Unexpected library IPC: ' + channel));
  });

  renderInLibraryApplication('library', 'catalog');
  await user.click(screen.getByRole('button', { name: 'Открыть библиотеку…' }));

  expect(mockIpc.invoke.mock.calls.some(([channel]) => channel === 'library:chooseCatalog')).toBe(
    true,
  );
  expect(await screen.findByText('Аудиофайлы не найдены.')).toBeInTheDocument();
  expect(screen.getByText('Music')).toBeInTheDocument();
});
