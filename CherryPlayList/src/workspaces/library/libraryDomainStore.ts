import { ipcService } from '@shared/services/ipcService';
import { create } from 'zustand';

import { TagType } from '../../../Domains/Library';
import type { LibrarySnapshot } from '../../../Domains/Library/contracts';

import type { LibraryTrack, LibraryTagType } from './libraryData';

interface State {
  snapshot: LibrarySnapshot;
  ready: boolean;
  selectedTrackId: string | null;
  busy: boolean;
  error: string | null;
  tracks: LibraryTrack[];
  availableTags: string[];
  tagTypesByName: Record<string, LibraryTagType>;
  groupTagsByGroupId: Record<string, string[]>;
  chooseCatalog: () => Promise<void>;
  refresh: () => Promise<void>;
  importFile: () => Promise<void>;
  selectTrack: (id: string) => void;
  setBpm: (id: string, bpm: number) => Promise<void>;
  setTimeSignature: (id: string, timeSignature: string) => Promise<void>;
  setBpmFromTaps: (id: string, timestamps: number[]) => Promise<void>;
  createTag: (id: string, name: string, type: LibraryTagType) => Promise<void>;
  assignTag: (id: string, tagName: string) => Promise<void>;
  removeTag: (id: string, tagName: string) => Promise<void>;
  removeGroupTag: (id: string, tagName: string) => Promise<void>;
  assignGroupTag: (id: string, tagName: string) => Promise<void>;
  createGroupTag: (id: string, name: string, type: LibraryTagType) => Promise<void>;
}

const empty: LibrarySnapshot = { tracks: [], tags: [], groups: [] };
const basename = (path: string): string => path.split(/[\\/]/).pop() ?? path;

export const useLibraryStore = create<State>((set, get) => {
  const applySnapshot = (snapshot: LibrarySnapshot) => {
    const tags = new Map(snapshot.tags.map((tag) => [tag.id, tag]));
    const groups = new Map(
      snapshot.groups.flatMap((group) => group.trackIds.map((id) => [id, group.id] as const)),
    );
    set({
      snapshot,
      tracks: snapshot.tracks.map((track) => ({
        id: track.id,
        title: basename(track.fileRef),
        artist: '',
        audioFileFormats: [basename(track.fileRef).split('.').pop()?.toUpperCase() ?? ''],
        audioFilePath: track.fileRef,
        bpm: track.bpm,
        timeSignature: track.timeSignature,
        tags: track.tagIds.flatMap((id) => {
          const tag = tags.get(id);
          return tag ? [tag.name] : [];
        }),
        versionGroupId: groups.get(track.id),
      })),
      availableTags: snapshot.tags.map((tag) => tag.name),
      tagTypesByName: Object.fromEntries(
        snapshot.tags.map((tag) => [
          tag.name,
          tag.type === String(TagType.Dance) ? 'dance' : 'general',
        ]),
      ),
      groupTagsByGroupId: Object.fromEntries(
        snapshot.groups.map((group) => [
          group.id,
          snapshot.tags
            .filter((tag) =>
              group.trackIds.every((id) =>
                snapshot.tracks.find((track) => track.id === id)?.tagIds.includes(tag.id),
              ),
            )
            .map((tag) => tag.name),
        ]),
      ),
      ready: true,
      selectedTrackId: snapshot.tracks.some((track) => track.id === get().selectedTrackId)
        ? get().selectedTrackId
        : (snapshot.tracks[0]?.id ?? null),
      error: null,
    });
  };
  const command = async <T>(channel: string, payload?: object): Promise<T> => {
    set({ busy: true, error: null });
    try {
      return await ipcService.invoke<T>(channel, payload);
    } catch (error) {
      set({ error: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally {
      set({ busy: false });
    }
  };
  return {
    snapshot: empty,
    ready: false,
    selectedTrackId: null,
    busy: false,
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    chooseCatalog: async () => {
      const chosen = await command<{ snapshot: LibrarySnapshot } | null>('library:chooseCatalog');
      if (chosen) applySnapshot(chosen.snapshot);
    },
    refresh: async () => applySnapshot(await command<LibrarySnapshot>('library:getSnapshot')),
    importFile: async () => {
      const path = await ipcService.showOpenFileDialog({
        title: 'Добавить аудиофайл',
        filters: [{ name: 'Аудио', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg'] }],
      });
      if (!path) return;
      const result = await command<{ snapshot: LibrarySnapshot }>('library:importFile', { path });
      applySnapshot(result.snapshot);
    },
    selectTrack: (selectedTrackId) => set({ selectedTrackId }),
    setBpm: async (trackId, bpm) =>
      applySnapshot(await command<LibrarySnapshot>('library:setBpm', { trackId, bpm })),
    setTimeSignature: async (trackId, timeSignature) =>
      applySnapshot(
        await command<LibrarySnapshot>('library:setTimeSignature', { trackId, timeSignature }),
      ),
    setBpmFromTaps: async (trackId, timestamps) => {
      const result = await command<{ snapshot: LibrarySnapshot }>('library:setBpmFromTaps', {
        trackId,
        timestamps,
      });
      applySnapshot(result.snapshot);
    },
    createTag: async (trackId, name, type) => {
      const snapshot = await command<LibrarySnapshot>('library:createTag', {
        name,
        type: type === 'dance' ? TagType.Dance : TagType.Ordinary,
      });
      applySnapshot(snapshot);
      const tag = snapshot.tags.at(-1);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:assignTagToTrack', { trackId, tagId: tag.id }),
        );
      else applySnapshot(snapshot);
    },
    assignTag: async (trackId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:assignTagToTrack', { trackId, tagId: tag.id }),
        );
    },
    removeTag: async (trackId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:removeTagFromTrack', { trackId, tagId: tag.id }),
        );
    },
    assignGroupTag: async (groupId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:assignTagToGroup', { groupId, tagId: tag.id }),
        );
    },
    createGroupTag: async (groupId, name, type) => {
      const snapshot = await command<LibrarySnapshot>('library:createTag', {
        name,
        type: type === 'dance' ? TagType.Dance : TagType.Ordinary,
      });
      applySnapshot(snapshot);
      const tag = snapshot.tags.at(-1);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:assignTagToGroup', { groupId, tagId: tag.id }),
        );
    },
    removeGroupTag: async (groupId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibrarySnapshot>('library:removeTagFromGroup', { groupId, tagId: tag.id }),
        );
    },
  };
});
