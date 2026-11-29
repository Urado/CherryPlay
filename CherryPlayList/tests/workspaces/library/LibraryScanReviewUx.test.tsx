import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';
import { LibraryScanReview } from '../../../src/workspaces/library/LibraryScanReview';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({
    activeTrackId: null,
    playerStatus: 'paused',
    startPlayback: jest.fn(),
    pausePlayback: jest.fn(),
  }),
}));

const makePlan = (tagNames: string[] = ['Slow']): LibraryScanPlan => ({
  tags: tagNames.map((name) => ({ name, type: 'general' })),
  tracks: [
    {
      kind: 'new-track',
      fileRefs: ['Slow/song.mp3'],
      contentHash: 'content-hash',
      tagNames,
    },
  ],
});

const renderReview = (plan: LibraryScanPlan, fileCount = 1, props = {}) =>
  render(
    <LibraryScanReview
      active
      preview={{ plan, fileCount, scanErrors: [] }}
      scanning={false}
      applying={false}
      progress={{ processed: 0, total: 0, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{ Slow: 'general' }}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={jest.fn()}
      {...props}
    />,
  );

test('explains that the previewed plan will be applied and distinguishes file and change counts', () => {
  renderReview(makePlan(), 7);

  const review = screen.getByRole('region', { name: 'Проверка изменений' });
  expect(within(review).getByText(/найдено аудиофайлов: 7/i)).toHaveTextContent(
    /1 строка плана.*несколько файлов могут относиться к одному треку/i,
  );
  expect(within(review).getByRole('status')).toHaveTextContent('Будет применён весь план.');
  expect(screen.getByRole('button', { name: 'Применить' })).toBeInTheDocument();
});

test('reports an empty scan separately from a scan that found files with no changes', () => {
  const emptyPlan: LibraryScanPlan = { tags: [], tracks: [] };
  const { rerender } = renderReview(emptyPlan, 0);

  expect(screen.getByText(/аудиофайлы не найдены/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Готово' })).toBeInTheDocument();

  rerender(
    <LibraryScanReview
      active
      preview={{ plan: emptyPlan, fileCount: 4, scanErrors: [] }}
      scanning={false}
      applying={false}
      progress={{ processed: 0, total: 0, currentPath: '' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{}}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={jest.fn()}
    />,
  );

  expect(screen.getByText(/изменений нет/i)).toBeInTheDocument();
  expect(screen.queryByText(/аудиофайлы не найдены/i)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Готово' })).toBeInTheDocument();
});

test('keeps proposed tag choices available after collapsing the shared tag controls', async () => {
  const user = userEvent.setup();
  renderReview(
    makePlan([
      'Slow',
      'Tango',
      'Waltz',
      'Rumba',
      'Salsa',
      'Foxtrot',
      'Swing',
      'Polka',
      'Disco',
      'Blues',
    ]),
  );

  const toggle = screen.getByRole('button', { name: /предложенные теги/i });
  if (toggle.getAttribute('aria-expanded') !== 'true') await user.click(toggle);
  const suggestions = screen.getByRole('group', { name: 'Предложенные теги' });
  const tango = within(suggestions).getByRole('checkbox', { name: 'Tango' });
  await user.click(tango);
  await user.click(toggle);
  expect(tango).not.toBeVisible();

  await user.click(toggle);
  expect(within(suggestions).getByRole('checkbox', { name: 'Tango' })).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Применить' }));
  expect(screen.getByRole('button', { name: 'Применить' })).toBeEnabled();
});

test.each([
  ['files', 'Поиск аудиофайлов'],
  ['bpm', 'Анализ BPM'],
] as const)('announces the %s scan stage with its own progress counter', (stage, label) => {
  render(
    <LibraryScanReview
      active
      preview={null}
      scanning
      applying={false}
      progress={{ stage, processed: 3, total: 12, currentPath: 'Music/song.mp3' }}
      error={null}
      workspaceId="library"
      tagTypesByName={{}}
      onCancelScan={jest.fn()}
      onClose={jest.fn()}
      onRescan={jest.fn()}
      onApply={jest.fn()}
    />,
  );

  expect(screen.getByRole('progressbar', { name: label })).toHaveValue(3);
  expect(screen.getByText(/3 из 12/i)).toBeInTheDocument();
});
