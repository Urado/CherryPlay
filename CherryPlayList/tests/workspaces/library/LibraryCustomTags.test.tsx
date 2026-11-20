import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';

test('creates a custom dance tag directly from a track row', async () => {
  const createTag = jest.fn().mockResolvedValue(undefined);
  useLibraryStore.setState({
    ready: true,
    tracks: [{ id: 'track', title: 'Track', artist: '', audioFileFormats: [], tags: [] }],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    refresh: jest.fn().mockResolvedValue(undefined),
    createTag,
  });
  render(<LibraryView workspaceId="library" zoneId="catalog" />);
  const user = userEvent.setup();
  const row = screen.getByRole('button', { name: /Track/ });
  await user.click(within(row).getByRole('button', { name: 'Добавить танец к треку' }));
  await user.type(screen.getByRole('searchbox', { name: 'Поиск тегов' }), 'Блюз');
  await user.click(screen.getByRole('button', { name: 'Добавить «Блюз»' }));
  expect(createTag).toHaveBeenCalledWith('track', 'Блюз', 'dance');
});
