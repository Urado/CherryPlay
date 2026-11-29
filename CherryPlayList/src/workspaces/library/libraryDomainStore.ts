import { ipcService } from '@shared/services/ipcService';
import { create } from 'zustand';

import { TagType } from '../../../Domains/Library';
import type { LibrarySnapshot } from '../../../Domains/Library/contracts';
import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';

import type { LibraryTrack, LibraryTagType } from './libraryData';

export interface LibraryScanPreview {
  plan: LibraryScanPlan;
  fileCount: number;
  scanErrors: Array<{ path: string; error: string }>;
  playablePathsByFileRef?: Record<string, string>;
}

type LibraryViewSnapshot = Omit<LibrarySnapshot, 'tracks'> & {
  tracks: Array<LibrarySnapshot['tracks'][number] & { resolvedFilePath?: string | null }>;
};

export interface BpmAnalysisResult {
  analyzed: number;
  errors: Array<{ trackId: string; path: string; error: string }>;
  cancelled: boolean;
}

interface State {
  snapshot: LibraryViewSnapshot;
  ready: boolean;
  libraryDirectory: string | null;
  selectedTrackId: string | null;
  busy: boolean;
  workflowLocked: boolean;
  setWorkflowLocked: (locked: boolean) => void;
  error: string | null;
  tracks: LibraryTrack[];
  availableTags: string[];
  tagTypesByName: Record<string, LibraryTagType>;
  groupTagsByGroupId: Record<string, string[]>;
  chooseCatalog: () => Promise<'created' | 'already-exists' | undefined>;
  previewScan: (jobId: string, analyzeBpm?: boolean) => Promise<LibraryScanPreview>;
  applyScan: (plan: LibraryScanPlan, jobId: string) => Promise<void>;
  cancelScan: (jobId: string) => Promise<{ cancelled: boolean }>;
  refresh: () => Promise<void>;
  importFile: () => Promise<void>;
  selectTrack: (id: string) => void;
  analyzeTempo: (
    id: string,
  ) => Promise<Array<{ bpm: number; timeSignature: string; tpm?: number }>>;
  analyzeMissingBpm: (jobId: string) => Promise<BpmAnalysisResult>;
  cancelBpmAnalysis: (jobId: string) => Promise<{ cancelled: boolean }>;
  setBpm: (id: string, bpm: number) => Promise<void>;
  setTpm: (id: string, tpm: number) => Promise<void>;
  setTimeSignature: (id: string, timeSignature: string) => Promise<void>;
  setBpmFromTaps: (id: string, timestamps: number[]) => Promise<void>;
  createTag: (id: string, name: string, type: LibraryTagType) => Promise<void>;
  assignTag: (id: string, tagName: string) => Promise<void>;
  removeTag: (id: string, tagName: string) => Promise<void>;
  removeGroupTag: (id: string, tagName: string) => Promise<void>;
  assignGroupTag: (id: string, tagName: string) => Promise<void>;
  createGroupTag: (id: string, name: string, type: LibraryTagType) => Promise<void>;
}

const empty: LibraryViewSnapshot = { tracks: [], tags: [], groups: [] };
const basename = (path: string): string => path.split(/[\\/]/).pop() ?? path;

export const useLibraryStore = create<State>((set, get) => {
  const applySnapshot = (snapshot: LibraryViewSnapshot, libraryDirectory?: string) => {
    const tags = new Map(snapshot.tags.map((tag) => [tag.id, tag]));
    const groups = new Map(
      snapshot.groups.flatMap((group) => group.trackIds.map((id) => [id, group.id] as const)),
    );
    set({
      ...(libraryDirectory !== undefined ? { libraryDirectory } : {}),
      snapshot,
      tracks: snapshot.tracks.map((track) => {
        const displayPath = track.fileRef || track.sourceRef || '';
        const playablePath = track.resolvedFilePath || undefined;
        const formatPath = playablePath || track.fileRef || track.fileRefs?.[0] || '';
        const extension = formatPath
          ? basename(formatPath).split('.').pop()?.toUpperCase()
          : undefined;
        return {
          id: track.id,
          title: basename(displayPath) || 'Аудиофайл недоступен',
          artist: '',
          audioFileFormats: extension ? [extension] : [],
          audioFilePath: playablePath,
          bpm: track.bpm,
          tpm: track.tpm,
          timeSignature: track.timeSignature,
          tempoCandidates: track.tempoCandidates,
          tags: track.tagIds.flatMap((id) => {
            const tag = tags.get(id);
            return tag ? [tag.name] : [];
          }),
          versionGroupId: groups.get(track.id),
        };
      }),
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
    libraryDirectory: null,
    selectedTrackId: null,
    busy: false,
    workflowLocked: false,
    setWorkflowLocked: (workflowLocked) =>
      set((state) => (state.workflowLocked === workflowLocked ? state : { workflowLocked })),
    error: null,
    tracks: [],
    availableTags: [],
    tagTypesByName: {},
    groupTagsByGroupId: {},
    chooseCatalog: async () => {
      const chosen = await command<{
        status: 'created' | 'already-exists';
        selectedDirectory: string;
        snapshot: LibraryViewSnapshot;
      } | null>('library:chooseCatalog');
      if (!chosen) return undefined;
      applySnapshot(chosen.snapshot, chosen.selectedDirectory);
      return chosen.status;
    },
    previewScan: (jobId, analyzeBpm) =>
      ipcService.invoke<LibraryScanPreview>('library:previewScan', { jobId, analyzeBpm }, false),
    applyScan: async (plan, jobId) => {
      const result = await command<{ snapshot: LibraryViewSnapshot }>('library:applyScan', {
        plan,
        jobId,
      });
      applySnapshot(result.snapshot);
    },
    cancelScan: (jobId) => ipcService.invoke('library:cancelScan', { jobId }, false),
    refresh: async () => applySnapshot(await command<LibraryViewSnapshot>('library:getSnapshot')),
    importFile: async () => {
      const path = await ipcService.showOpenFileDialog({
        title: 'Добавить аудиофайл',
        filters: [{ name: 'Аудио', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg'] }],
      });
      if (!path) return;
      const result = await command<{ snapshot: LibraryViewSnapshot }>('library:importFile', {
        path,
      });
      applySnapshot(result.snapshot);
    },
    selectTrack: (selectedTrackId) => set({ selectedTrackId }),
    analyzeTempo: async (trackId) => {
      const result = await ipcService.invoke<{
        candidates: Array<{ bpm: number; timeSignature: string; tpm?: number }>;
        snapshot: LibraryViewSnapshot;
      }>('library:analyzeAndStoreTempo', { trackId }, false);
      applySnapshot(result.snapshot);
      return result.candidates;
    },
    analyzeMissingBpm: async (jobId) => {
      const result = await ipcService.invoke<BpmAnalysisResult & { snapshot: LibraryViewSnapshot }>(
        'library:analyzeMissingBpm',
        { jobId },
        false,
      );
      applySnapshot(result.snapshot);
      return result;
    },
    cancelBpmAnalysis: (jobId) => ipcService.invoke('library:cancelBpmAnalysis', { jobId }, false),
    setBpm: async (trackId, bpm) =>
      applySnapshot(await command<LibraryViewSnapshot>('library:setBpm', { trackId, bpm })),
    setTpm: async (trackId, tpm) =>
      applySnapshot(await command<LibraryViewSnapshot>('library:setTpm', { trackId, tpm })),
    setTimeSignature: async (trackId, timeSignature) =>
      applySnapshot(
        await command<LibraryViewSnapshot>('library:setTimeSignature', { trackId, timeSignature }),
      ),
    setBpmFromTaps: async (trackId, timestamps) => {
      const result = await command<{ snapshot: LibraryViewSnapshot }>('library:setBpmFromTaps', {
        trackId,
        timestamps,
      });
      applySnapshot(result.snapshot);
    },
    createTag: async (trackId, name, type) => {
      const snapshot = await command<LibraryViewSnapshot>('library:createTag', {
        name,
        type: type === 'dance' ? TagType.Dance : TagType.Ordinary,
      });
      applySnapshot(snapshot);
      const tag = snapshot.tags.at(-1);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:assignTagToTrack', {
            trackId,
            tagId: tag.id,
          }),
        );
      else applySnapshot(snapshot);
    },
    assignTag: async (trackId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:assignTagToTrack', {
            trackId,
            tagId: tag.id,
          }),
        );
    },
    removeTag: async (trackId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:removeTagFromTrack', {
            trackId,
            tagId: tag.id,
          }),
        );
    },
    assignGroupTag: async (groupId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:assignTagToGroup', {
            groupId,
            tagId: tag.id,
          }),
        );
    },
    createGroupTag: async (groupId, name, type) => {
      const snapshot = await command<LibraryViewSnapshot>('library:createTag', {
        name,
        type: type === 'dance' ? TagType.Dance : TagType.Ordinary,
      });
      applySnapshot(snapshot);
      const tag = snapshot.tags.at(-1);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:assignTagToGroup', {
            groupId,
            tagId: tag.id,
          }),
        );
    },
    removeGroupTag: async (groupId, name) => {
      const tag = get().snapshot.tags.find((item) => item.name === name);
      if (tag)
        applySnapshot(
          await command<LibraryViewSnapshot>('library:removeTagFromGroup', {
            groupId,
            tagId: tag.id,
          }),
        );
    },
  };
});
