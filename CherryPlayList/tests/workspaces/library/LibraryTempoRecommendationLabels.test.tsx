import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackGroupView } from '../../../src/workspaces/library/LibraryTrackGroupView';

jest.mock('@shared/hooks', () => ({
  usePlaybackPreview: () => ({ startPlayback: jest.fn(), pausePlayback: jest.fn() }),
}));

test('distinguishes the saved tempo from a recommendation and explains that selection saves it', () => {
  const setBpm = jest.fn().mockResolvedValue(undefined);
  const setTimeSignature = jest.fn().mockResolvedValue(undefined);
  useLibraryStore.setState({
    selectedTrackId: 'track',
    tracks: [
      {
        id: 'track',
        title: 'Track',
        artist: '',
        audioFileFormats: ['WAV'],
        audioFilePath: '/track.wav',
        tags: [],
        bpm: 118,
        timeSignature: '3/4',
        tempoCandidates: [{ bpm: 120, timeSignature: '4/4' }],
      },
    ],
    snapshot: { tracks: [], tags: [], groups: [] },
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    workflowLocked: false,
    analyzeTempo: jest.fn().mockResolvedValue([{ bpm: 120, timeSignature: '4/4' }]),
    setBpm,
    setTimeSignature,
  });

  render(<LibraryTrackGroupView workspaceId="library" zoneId="group" />);

  const options = within(screen.getByRole('group', { name: 'Варианты BPM' }));
  expect(options.getByText('Сохранено')).toBeVisible();
  expect(options.getByText('Рекомендация')).toBeVisible();
  expect(screen.getByText(/выбор варианта сразу сохранит bpm и размер/i)).toBeVisible();

  fireEvent.click(options.getByRole('button', { name: /120 BPM.*4\/4/ }));

  expect(setBpm).toHaveBeenCalledWith('track', 120);
  expect(setTimeSignature).toHaveBeenCalledWith('track', '4/4');
  return Promise.resolve();
});
