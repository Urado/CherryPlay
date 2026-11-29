import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';

import { renderInLibraryApplication } from './libraryTestApplication';

test('starts without demonstration tracks and offers to open a library', () => {
  renderInLibraryApplication('library', 'catalog');
  expect(screen.queryAllByText('Blue Skies')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Открыть библиотеку…' })).toBeInTheDocument();
});
