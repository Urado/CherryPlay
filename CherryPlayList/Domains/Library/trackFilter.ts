export interface LibraryTempoRange {
  min?: number;
  max?: number;
}

export interface LibraryTrackFilter {
  query?: string;
  bpm?: LibraryTempoRange;
  tpm?: LibraryTempoRange;
  timeSignatures?: readonly string[];
  danceTags?: readonly string[];
  otherTags?: readonly string[];
}

interface FilterableLibraryTrack {
  title: string;
  bpm?: number;
  tpm?: number;
  timeSignature?: string;
  tags: readonly string[];
}

const matchesRange = (value: number | undefined, range: LibraryTempoRange | undefined): boolean => {
  if (range?.min === undefined && range?.max === undefined) {
    return true;
  }
  if (value === undefined || !Number.isFinite(value)) {
    return false;
  }
  return (
    (range.min === undefined || value >= range.min) &&
    (range.max === undefined || value <= range.max)
  );
};

export const filterLibraryTracks = <T extends FilterableLibraryTrack>(
  tracks: readonly T[],
  criteria: LibraryTrackFilter,
): T[] => {
  const query = criteria.query?.trim().toLocaleLowerCase() ?? '';
  const selectedTags = [...(criteria.danceTags ?? []), ...(criteria.otherTags ?? [])];
  const selectedTimeSignatures = criteria.timeSignatures ?? [];

  return tracks.filter((track) => {
    if (query && !track.title.toLocaleLowerCase().includes(query)) {
      return false;
    }
    if (!matchesRange(track.bpm, criteria.bpm) || !matchesRange(track.tpm, criteria.tpm)) {
      return false;
    }
    if (
      selectedTimeSignatures.length > 0 &&
      !selectedTimeSignatures.includes(track.timeSignature ?? '')
    ) {
      return false;
    }
    return selectedTags.every((tag) => track.tags.includes(tag));
  });
};
