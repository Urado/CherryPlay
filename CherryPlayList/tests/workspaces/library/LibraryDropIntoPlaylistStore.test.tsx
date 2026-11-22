import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { useGlobalHistoryStore } from '../../../src/shared/stores/globalHistoryStore';
import {
  useProjectStore,
  initializeProjectStoreHistory,
} from '../../../src/shared/stores/projectStore';
import { initializeGlobalHistory } from '../../../src/shared/stores/projectStoreFactory';
import type { LibraryTrack } from '../../../src/workspaces/library/libraryData';
import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';
import { PlaylistView } from '../../../src/workspaces/playlist/PlaylistView';

jest.mock('react', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return { ...ReactModule, default: ReactModule };
});

jest.mock('../../../src/workspaces/player/hooks/usePlayerMode', () => ({
  usePlayerMode: () => ({ currentTrack: null, status: 'stopped' }),
}));

jest.mock('../../../src/workspaces/player/hooks/usePlayerStateHelpers', () => ({
  usePlayerStateHelpers: () => ({
    getEffectiveTrackSettings: () => ({ actionAfterTrack: 'none', pauseBetweenTracks: 0 }),
  }),
}));

jest.mock('../../../src/shared/components/loudness/TrackLoudnessRowControls', () => ({
  TrackLoudnessRowControls: () => null,
}));

jest.mock('../../../src/shared/services', () => ({
  fileService: { isValidAudioFile: (path: string) => path.endsWith('.mp3') },
  ipcService: {
    getAudioDuration: jest.fn().mockResolvedValue(undefined),
    findAudioFilesRecursive: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../../../src/workspaces/library/LibraryTagPicker', () => ({
  LibraryTagPicker: () => null,
}));

jest.mock('@shared/components', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    ListRow: ({
      children,
      baseClassName: _baseClassName,
      isSelected: _isSelected,
      isActive: _isActive,
      isPlaying: _isPlaying,
      ...props
    }: React.ComponentProps<'div'> & {
      baseClassName?: string;
      isSelected?: boolean;
      isActive?: boolean;
      isPlaying?: boolean;
    }) => ReactModule.createElement('div', { ...props, role: 'button' }, children),
    PlayButton: () => null,
    Chip: () => null,
    Content: ({ children, ...props }: React.ComponentProps<'span'>) =>
      ReactModule.createElement('span', props, children),
    Secondary: ({ children, ...props }: React.ComponentProps<'span'>) =>
      ReactModule.createElement('span', props, children),
    ItemList: ({
      children,
      emptyState,
      onDrop,
      ...props
    }: React.ComponentProps<'div'> & {
      onDrop?: React.DragEventHandler;
      emptyState?: React.ReactNode;
    }) =>
      ReactModule.createElement(
        'div',
        { ...props, onDrop, 'data-testid': 'playlist' },
        ReactModule.Children.toArray(children).length > 0 ? children : emptyState,
      ),
    DropIndicator: () => null,
    ProjectItemRow: ({ item }: { item: { name: string } }) =>
      ReactModule.createElement('div', null, item.name),
    EmptyState: ({ message }: { message: string }) =>
      ReactModule.createElement('div', null, message),
    WorkspaceHeader: () => null,
    HourDividerAfterTrackRow: () => null,
    HourDividerListBottom: () => null,
    TrackLoudnessRowControls: () => null,
    IconButton: () => null,
  };
});

const libraryTrack: LibraryTrack = {
  id: 'library-track-1',
  title: 'Blue Skies',
  artist: 'Ella Fitzgerald',
  audioFilePath: 'C:/Music/blue-skies.mp3',
  tags: [],
  audioFileFormats: ['MP3'],
};

const makeDataTransfer = (): DataTransfer => {
  const values = new Map<string, string>();
  return {
    types: ['application/json'],
    effectAllowed: 'all',
    setData: (type: string, value: string) => values.set(type, value),
    getData: (type: string) => values.get(type) ?? '',
  } as unknown as DataTransfer;
};

describe('library track drop into the real playlist view', () => {
  beforeEach(() => {
    initializeProjectStoreHistory();
    initializeGlobalHistory();
    useProjectStore.getState().newProject();
    useGlobalHistoryStore.getState().clearHistory();
  });

  afterEach(() => {
    useProjectStore.getState().newProject();
    useGlobalHistoryStore.getState().clearHistory();
  });

  it('adds the dragged audio file to the project and undoes the addition', () => {
    render(
      <>
        <LibraryTrackRow track={libraryTrack} isSelected={false} onSelect={() => undefined} />
        <PlaylistView workspaceId="playlist" zoneId="playlist" />
      </>,
    );

    const transfer = makeDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: /Blue Skies/ }), {
      dataTransfer: transfer,
    });
    expect(JSON.parse(transfer.getData('application/json'))).toEqual({
      type: 'fileBrowser',
      paths: [libraryTrack.audioFilePath],
      directories: [],
    });

    const playlist = screen.getByTestId('playlist');
    fireEvent.drop(playlist, { dataTransfer: transfer });

    expect(useProjectStore.getState().items).toHaveLength(1);
    expect(useProjectStore.getState().items[0]).toMatchObject({
      path: libraryTrack.audioFilePath,
      name: 'blue-skies.mp3',
    });
    expect(screen.getByText('blue-skies.mp3')).toBeInTheDocument();
    expect(useGlobalHistoryStore.getState().canUndo()).toBe(true);

    act(() => {
      useGlobalHistoryStore.getState().undo();
    });

    expect(useProjectStore.getState().items).toEqual([]);
    expect(screen.queryByText('blue-skies.mp3')).not.toBeInTheDocument();
  });
});
