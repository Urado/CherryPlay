import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { useGlobalHistoryStore } from '../../../src/shared/stores/globalHistoryStore';
import {
  initializeProjectStoreHistory,
  useProjectStore,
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
  const actual = jest.requireActual<Record<string, unknown>>('@shared/components');
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    ...actual,
    DropIndicator: () => null,
    ProjectItemRow: ({ item }: { item: { name: string } }) =>
      ReactModule.createElement('div', null, item.name),
    EmptyState: ({ message }: { message: string }) =>
      ReactModule.createElement('div', null, message),
    WorkspaceHeader: () => null,
    HourDividerAfterTrackRow: () => null,
    HourDividerListBottom: () => null,
    IconButton: () => null,
  };
});

const libraryTrack: LibraryTrack = {
  id: 'library-track-real-components',
  title: 'Blue Skies',
  artist: 'Ella Fitzgerald',
  audioFilePath: 'C:/Music/blue-skies.mp3',
  tags: [],
  audioFileFormats: ['MP3'],
};

const createDataTransfer = (): DataTransfer => {
  const values = new Map<string, string>();
  return {
    types: ['application/json'],
    effectAllowed: 'all',
    setData: (type: string, value: string) => values.set(type, value),
    getData: (type: string) => values.get(type) ?? '',
  } as unknown as DataTransfer;
};

describe('library drag and drop with real playlist components', () => {
  beforeEach(() => {
    initializeProjectStoreHistory();
    initializeGlobalHistory();
    useProjectStore.getState().newProject();
    useProjectStore.setState({
      items: [{ id: 'existing-track', path: 'D:/music/existing.mp3', name: 'Existing Track' }],
    });
    useGlobalHistoryStore.getState().clearHistory();
  });

  afterEach(() => {
    useProjectStore.getState().newProject();
    useGlobalHistoryStore.getState().clearHistory();
  });

  it('adds a library audio file through ItemList and removes it with undo', () => {
    render(
      <>
        <LibraryTrackRow track={libraryTrack} isSelected={false} onSelect={() => undefined} />
        <PlaylistView workspaceId="playlist" zoneId="playlist" />
      </>,
    );

    const dataTransfer = createDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: /Blue Skies/ }), { dataTransfer });

    const existingTrack = screen.getByText('Existing Track');
    fireEvent.dragOver(existingTrack, { dataTransfer });
    fireEvent.drop(existingTrack, { dataTransfer });

    expect(useProjectStore.getState().items).toHaveLength(2);
    expect(useProjectStore.getState().items[0]).toMatchObject({
      path: libraryTrack.audioFilePath,
      name: 'blue-skies.mp3',
    });
    expect(screen.getByText('blue-skies.mp3')).toBeInTheDocument();
    expect(useGlobalHistoryStore.getState().canUndo()).toBe(true);

    act(() => {
      useGlobalHistoryStore.getState().undo();
    });

    expect(useProjectStore.getState().items).toMatchObject([
      { id: 'existing-track', name: 'Existing Track' },
    ]);
    expect(screen.queryByText('blue-skies.mp3')).not.toBeInTheDocument();
  });
});
