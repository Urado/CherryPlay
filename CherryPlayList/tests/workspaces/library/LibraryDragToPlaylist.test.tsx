import '@testing-library/jest-dom';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';

import { DEFAULT_PLAYLIST_WORKSPACE_ID } from '../../../src/core/constants/workspace';
import { useWorkspaceDragAndDrop } from '../../../src/shared/hooks/useWorkspaceDragAndDrop';
import { flattenItemsForDisplay } from '../../../src/shared/utils/playerItemsUtils';
import type { LibraryTrack } from '../../../src/workspaces/library/libraryData';
import { useLibraryStore } from '../../../src/workspaces/library/libraryDomainStore';
import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

const track: LibraryTrack = {
  id: 'library-track-1',
  title: 'Blue Skies',
  artist: 'Ella Fitzgerald',
  audioFilePath: 'C:/Music/blue-skies.mp3',
  tags: [],
  audioFileFormats: ['MP3'],
};

test('drags a library audio file using the FileBrowser drop contract', () => {
  render(<LibraryTrackRow track={track} isSelected={false} onSelect={() => undefined} />);

  const row = screen.getByRole('button', { name: /Blue Skies/ });
  expect(row).toHaveAttribute('draggable', 'true');

  const data = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, value: string) => data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: '',
  };
  fireEvent.dragStart(row, { dataTransfer });

  expect(JSON.parse(data.get('application/json') ?? '')).toEqual({
    type: 'fileBrowser',
    paths: ['C:/Music/blue-skies.mp3'],
    directories: [],
  });
});

test('drops the library track into the playlist and leaves the library source intact', () => {
  useLibraryStore.setState({ tracks: [track] });
  const libraryTracksBefore = useLibraryStore.getState().tracks;
  const playlistItems: Array<{ id: string; path: string; name: string }> = [];
  const onAddTracksAt = jest.fn();
  const { result } = renderHook(() =>
    useWorkspaceDragAndDrop({
      displayItems: flattenItemsForDisplay(playlistItems),
      items: playlistItems,
      tracks: [],
      selectedItemIds: new Set<string>(),
      workspaceId: DEFAULT_PLAYLIST_WORKSPACE_ID,
      isValidAudioFile: (path) => path.endsWith('.mp3'),
      onAddTracks: jest.fn(),
      onAddTracksAt,
    }),
  );

  render(<LibraryTrackRow track={track} isSelected={false} onSelect={() => undefined} />);
  const row = screen.getByRole('button', { name: /Blue Skies/ });
  const data = new Map<string, string>();
  const dataTransfer = {
    types: ['application/json'],
    setData: (type: string, value: string) => data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: '',
  } as unknown as DataTransfer;
  fireEvent.dragStart(row, { dataTransfer });
  const dropEvent = {
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    dataTransfer,
  } as unknown as React.DragEvent;

  act(() => result.current.handleDropOnContainer(dropEvent));

  expect(onAddTracksAt).toHaveBeenCalledWith(
    [{ path: track.audioFilePath, name: 'blue-skies.mp3', duration: undefined }],
    0,
  );
  expect(useLibraryStore.getState().tracks).toEqual(libraryTracksBefore);
  expect(useLibraryStore.getState().tracks).toEqual([track]);
});
