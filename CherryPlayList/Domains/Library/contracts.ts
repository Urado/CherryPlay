export interface TrackSnapshot {
  id: string;
  fileRef: string;
  fileRefs?: string[];
  contentHash?: string;
  sourceRef?: string;
  sourceRefs?: string[];
  tagIds: string[];
  bpm?: number;
  timeSignature?: string;
  tpm?: number;
  tempoCandidates?: Array<{ bpm: number; timeSignature: string; tpm?: number }>;
}

export interface TagSnapshot {
  id: string;
  name: string;
  type: string;
}

export interface GroupSnapshot {
  id: string;
  trackIds: string[];
}

export interface LibrarySnapshot {
  tracks: TrackSnapshot[];
  tags: TagSnapshot[];
  groups: GroupSnapshot[];
}

export type LoadResult =
  | { status: 'found'; revision: number; snapshot: LibrarySnapshot }
  | { status: 'not-found' }
  | { status: 'corrupt' }
  | { status: 'error'; error: unknown };

export type SaveResult =
  | { status: 'saved'; revision: number }
  | { status: 'conflict'; currentRevision: number }
  | { status: 'invalid'; reason: string }
  | { status: 'error'; error: unknown };

export interface LibraryRepository {
  load(catalogRef: string): Promise<LoadResult>;
  save(
    catalogRef: string,
    snapshot: LibrarySnapshot,
    expectedRevision: number,
  ): Promise<SaveResult>;
}

export type CopyResult = { status: 'copied'; fileRef: string } | { status: 'error'; error: Error };

export interface LibraryFileStore {
  contentHash?(sourceFile: string, signal?: AbortSignal): Promise<string>;
  fileSize?(sourceFile: string, signal?: AbortSignal): Promise<number>;
  copyToLibrary(
    sourceFile: string,
    libraryDirectory: string,
    signal?: AbortSignal,
  ): Promise<CopyResult>;
  removeFromLibrary?(fileRef: string): Promise<void>;
}
