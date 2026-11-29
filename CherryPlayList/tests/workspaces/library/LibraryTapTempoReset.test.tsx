import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

test('clears the tapped tempo and starts a fresh series without saving BPM', () => {
  const setBpm = jest.fn().mockResolvedValue(undefined);
  useLibraryStore.setState({
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: [],
        tags: [],
        bpm: 90,
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    setBpm,
  });
  const clock = jest.spyOn(performance, 'now');
  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);
  const tap = screen.getByRole('button', { name: 'Настучать BPM' });

  clock.mockReturnValue(1000);
  fireEvent.click(tap);
  expect(screen.getByRole('button', { name: 'Сбросить настукивание BPM' })).toBeEnabled();
  clock.mockReturnValue(1500);
  fireEvent.click(tap);
  expect(screen.getByRole('button', { name: 'Применить BPM 120' })).toBeVisible();

  const reset = screen.getByRole('button', { name: 'Сбросить настукивание BPM' });
  reset.focus();
  fireEvent.click(reset);

  expect(screen.queryByRole('button', { name: /Применить BPM/ })).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Сбросить настукивание BPM' }),
  ).not.toBeInTheDocument();
  expect(tap).toHaveFocus();
  expect(screen.getByRole('spinbutton', { name: 'BPM' })).toHaveValue(90);
  expect(setBpm).not.toHaveBeenCalled();

  clock.mockReturnValue(1800);
  fireEvent.click(tap);
  expect(screen.queryByRole('button', { name: /Применить BPM/ })).not.toBeInTheDocument();
  clock.mockReturnValue(2400);
  fireEvent.click(tap);
  expect(screen.getByRole('button', { name: 'Применить BPM 100' })).toBeVisible();
});
