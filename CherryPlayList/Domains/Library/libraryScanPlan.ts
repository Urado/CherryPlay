export type LibraryScanFile = {
  path: string;
  relativePath: string;
  contentHash: string;
};

export type LibraryScanChange = {
  kind: 'new-track' | 'attach-path' | 'changed-path';
  fileRefs: string[];
  contentHash: string;
  tagNames: string[];
  existingTrackId?: string;
  previousContentHash?: string;
  resolution?: 'new-track' | 'same-track';
};

export type LibraryScanPlan = {
  tracks: LibraryScanChange[];
  tags: Array<{ name: string; type: string }>;
};
