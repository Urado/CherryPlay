export type LibraryTagType = 'dance' | 'general';

export const getLibraryTagType = (
  tag: string,
  tagTypesByName: Readonly<Record<string, LibraryTagType>>,
): LibraryTagType => tagTypesByName[tag] ?? 'general';

export interface LibraryTrack {
  id: string;
  title: string;
  artist: string;
  durationSeconds?: number;
  audioFileFormats: string[];
  audioFilePath?: string;
  bpm?: number;
  timeSignature?: string;
  tags: string[];
  versionGroupId?: string;
  versionLabel?: string;
}
