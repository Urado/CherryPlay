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
}

export interface FolderImportPlan {
  tags: Array<{ name: string; type: TagType }>;
  tracks: FolderImportTrack[];
}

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
  const tags = new Map<string, { name: string; type: TagType }>();
  const tracksByHash = new Map<string, FolderImportTrack>();

  for (const file of files) {
    for (const name of folderNames(rootDirectory, file.relativePath)) {
      const normalizedName = name.trim().toLocaleLowerCase();
      if (normalizedName && !tags.has(normalizedName)) {
        tags.set(normalizedName, { name: name.trim(), type: TagType.Ordinary });
      }
    }
  }
  for (const name of sharedTagNames) {
    const normalizedName = name.trim().toLocaleLowerCase();
    if (normalizedName && !tags.has(normalizedName)) {
      tags.set(normalizedName, { name: name.trim(), type: TagType.Ordinary });
    }
  }

  for (const file of files) {
    const track = tracksByHash.get(file.contentHash) ?? {
      sourcePaths: [],
      tagNames: [],
      contentHash: file.contentHash,
    };
    track.sourcePaths.push(file.path);
    for (const name of [...folderNames(rootDirectory, file.relativePath), ...sharedTagNames]) {
      const normalizedName = name.trim().toLocaleLowerCase();
      if (!normalizedName) continue;
      const displayName = tags.get(normalizedName)?.name ?? name.trim();
      if (!track.tagNames.some((tagName) => tagName.toLocaleLowerCase() === normalizedName)) {
        track.tagNames.push(displayName);
      }
    }
    tracksByHash.set(file.contentHash, track);
  }

  return { tags: [...tags.values()], tracks: [...tracksByHash.values()] };
};
