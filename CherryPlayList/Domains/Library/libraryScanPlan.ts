export type LibraryScanFile = {
  path: string;
  relativePath: string;
  contentHash: string;
};

export type LibraryScanChange = {
  kind: 'new-track' | 'attach-path' | 'changed-path' | 'tempo';
  fileRefs: string[];
  contentHash: string;
  tagNames: string[];
  existingTrackId?: string;
  previousContentHash?: string;
  resolution?: 'new-track' | 'same-track';
  tempoCandidates?: Array<{ bpm: number; timeSignature: string; tpm?: number }>;
};

export type LibraryScanPlan = {
  tracks: LibraryScanChange[];
  tags: Array<{ name: string; type: string }>;
};
