import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';

import { LibraryView } from '../../../src/workspaces/library/LibraryView';

test('starts without demonstration tracks and offers to open a library', () => {
  render(<LibraryView workspaceId="library" zoneId="catalog" />);
  expect(screen.queryAllByText('Blue Skies')).toHaveLength(0);
  expect(screen.getByRole('button', { name: /открыть библиотеку/i })).toBeInTheDocument();
});
