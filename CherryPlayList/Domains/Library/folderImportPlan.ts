import { TagType } from '.';

export interface FolderImportFile {
  path: string;
  relativePath: string;
  contentHash: string;
}

export interface FolderImportTrack {
  sourcePaths: string[];
  tagNames: string[];
  contentHash: string;
  tempoCandidates?: Array<{ bpm: number; timeSignature: string; tpm?: number }>;
}

export interface FolderImportPlan {
  tags: Array<{ name: string; type: TagType }>;
  tracks: FolderImportTrack[];
}

export interface ImportPlanFile {
  path: string;
  contentHash: string;
  tagNames: readonly string[];
}

export const buildImportPlan = (files: ImportPlanFile[]): FolderImportPlan => {
  const tags = new Map<string, { name: string; type: TagType }>();
  const tracksByHash = new Map<string, FolderImportTrack>();

  for (const file of files) {
    const track = tracksByHash.get(file.contentHash) ?? {
      sourcePaths: [],
      tagNames: [],
      contentHash: file.contentHash,
    };
    if (!track.sourcePaths.includes(file.path)) track.sourcePaths.push(file.path);
    for (const name of file.tagNames) {
      const trimmedName = name.trim();
      const normalizedName = trimmedName.toLocaleLowerCase();
      if (!normalizedName) continue;
      if (!tags.has(normalizedName)) {
        tags.set(normalizedName, { name: trimmedName, type: TagType.Ordinary });
      }
      const displayName = tags.get(normalizedName)?.name ?? trimmedName;
      if (!track.tagNames.some((tagName) => tagName.toLocaleLowerCase() === normalizedName)) {
        track.tagNames.push(displayName);
      }
    }
    tracksByHash.set(file.contentHash, track);
  }

  return { tags: [...tags.values()], tracks: [...tracksByHash.values()] };
};

const folderNames = (rootDirectory: string, relativePath: string): string[] => {
  const rootName =
    rootDirectory
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .at(-1) ?? '';
  const segments = relativePath.split(/[\\/]/).filter(Boolean);
  return [rootName, ...segments.slice(0, -1)].filter(Boolean);
};

export const buildFolderImportPlan = (
  rootDirectory: string,
  files: FolderImportFile[],
  sharedTagNames: string[] = [],
): FolderImportPlan => {
  const plan = buildImportPlan(
    files.map((file) => ({
      path: file.path,
      contentHash: file.contentHash,
      tagNames: [...folderNames(rootDirectory, file.relativePath), ...sharedTagNames],
    })),
  );
  const tags = new Map<string, { name: string; type: TagType }>();
  for (const file of files) {
    for (const name of folderNames(rootDirectory, file.relativePath)) {
      const trimmed = name.trim();
      if (trimmed && !tags.has(trimmed.toLocaleLowerCase())) {
        tags.set(trimmed.toLocaleLowerCase(), { name: trimmed, type: TagType.Ordinary });
      }
    }
  }
  for (const name of sharedTagNames) {
    const trimmed = name.trim();
    if (trimmed && !tags.has(trimmed.toLocaleLowerCase())) {
      tags.set(trimmed.toLocaleLowerCase(), { name: trimmed, type: TagType.Ordinary });
    }
  }
  return { ...plan, tags: [...tags.values()] };
};
