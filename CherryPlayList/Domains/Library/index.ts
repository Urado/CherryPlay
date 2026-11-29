export enum TagType {
  Ordinary = 'Обычный',
  Dance = 'Танец',
}

export interface TagInput {
  id: string;
  name: string;
  type: TagType;
}

export class Tag {
  private constructor(
    readonly id: string,
    readonly name: string,
    readonly type: TagType,
  ) {}

  static create(input: TagInput): Tag {
    if (!input.id.trim() || !input.name.trim() || !Object.values(TagType).includes(input.type)) {
      throw new Error('Tag id, name, and type are required');
    }
    return new Tag(input.id, input.name.trim(), input.type);
  }
}

export interface TempoCandidate {
  readonly bpm: number;
  readonly timeSignature: string;
  readonly tpm?: number;
}

export interface CatalogTrackInput {
  id: string;
  fileRef: string;
  fileRefs?: string[];
  contentHash?: string;
  tempoCandidates?: TempoCandidate[];
}

export const isTimeSignature = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9]\d*\/(1|2|4|8|16|32|64)$/.test(value);

export const validateTempoCandidates = (candidates: unknown): void => {
  if (
    !Array.isArray(candidates) ||
    candidates.length > 5 ||
    (candidates as unknown[]).some(
      (candidate: unknown) =>
        !candidate ||
        typeof candidate !== 'object' ||
        !('bpm' in candidate) ||
        typeof candidate.bpm !== 'number' ||
        !Number.isSafeInteger(candidate.bpm) ||
        candidate.bpm <= 0 ||
        !('timeSignature' in candidate) ||
        !isTimeSignature(candidate.timeSignature) ||
        ('tpm' in candidate &&
          (typeof candidate.tpm !== 'number' ||
            !Number.isFinite(candidate.tpm) ||
            candidate.tpm <= 0)),
    )
  )
    throw new Error(
      'Tempo candidates must contain at most five valid BPM and time signature pairs',
    );
};

export class CatalogTrack {
  private constructor(
    readonly id: string,
    readonly fileRef: string,
    readonly groupId: string | undefined,
    readonly tagIds: readonly string[],
    readonly bpm: number | undefined,
    readonly timeSignature: string | undefined,
    readonly fileRefs: readonly string[],
    readonly contentHash: string | undefined,
    readonly tempoCandidates: readonly TempoCandidate[] | undefined,
    readonly tpm: number | undefined,
  ) {}

  static create(input: CatalogTrackInput, groupId?: string): CatalogTrack {
    if (!input.id.trim()) throw new Error('Track id is required');
    const fileRefs = [...new Set(input.fileRefs ?? [input.fileRef])];
    if (
      fileRefs.some((fileRef) => !fileRef.trim()) ||
      (fileRefs.length > 0 && (!input.fileRef.trim() || !fileRefs.includes(input.fileRef))) ||
      (input.fileRefs === undefined && !input.fileRef.trim())
    )
      throw new Error('Track paths must include the primary file reference');
    if (input.contentHash !== undefined && !input.contentHash.trim())
      throw new Error('Content hash is required when provided');
    if (input.tempoCandidates !== undefined) validateTempoCandidates(input.tempoCandidates);
    return new CatalogTrack(
      input.id,
      input.fileRef,
      groupId,
      [],
      undefined,
      undefined,
      fileRefs,
      input.contentHash,
      input.tempoCandidates?.map((candidate) => ({ ...candidate })),
      undefined,
    );
  }

  assignTag(tagId: string): CatalogTrack {
    if (!tagId.trim()) throw new Error('Tag id is required');
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds.includes(tagId) ? this.tagIds : [...this.tagIds, tagId],
      this.bpm,
      this.timeSignature,
      this.fileRefs,
      this.contentHash,
      this.tempoCandidates,
      this.tpm,
    );
  }

  removeTag(tagId: string): CatalogTrack {
    if (!tagId.trim()) throw new Error('Tag id is required');
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds.filter((currentTagId) => currentTagId !== tagId),
      this.bpm,
      this.timeSignature,
      this.fileRefs,
      this.contentHash,
      this.tempoCandidates,
      this.tpm,
    );
  }

  setBpm(bpm: number): CatalogTrack {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('BPM must be a positive finite number');
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds,
      bpm,
      this.timeSignature,
      this.fileRefs,
      this.contentHash,
      this.tempoCandidates,
      this.tpm,
    );
  }

  setTempoCandidates(candidates: TempoCandidate[]): CatalogTrack {
    validateTempoCandidates(candidates);
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds,
      this.bpm,
      this.timeSignature,
      this.fileRefs,
      this.contentHash,
      candidates.map((candidate) => ({ ...candidate })),
      this.tpm,
    );
  }

  setTpm(tpm: number): CatalogTrack {
    if (!Number.isFinite(tpm) || tpm <= 0) throw new Error('TPM must be a positive finite number');
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds,
      this.bpm,
      this.timeSignature,
      this.fileRefs,
      this.contentHash,
      this.tempoCandidates,
      tpm,
    );
  }

  setTimeSignature(timeSignature: string): CatalogTrack {
    if (!isTimeSignature(timeSignature)) throw new Error('Invalid time signature');
    return new CatalogTrack(
      this.id,
      this.fileRef,
      this.groupId,
      this.tagIds,
      this.bpm,
      timeSignature,
      this.fileRefs,
      this.contentHash,
      this.tempoCandidates,
      this.tpm,
    );
  }
}

export interface TrackGroupInput {
  id: string;
  trackIds: readonly string[];
}

export class TrackGroup {
  private constructor(
    readonly id: string,
    readonly trackIds: readonly string[],
  ) {}

  static create(input: TrackGroupInput): TrackGroup {
    if (!input.id.trim()) throw new Error('Group id is required');
    if (input.trackIds.length === 0) throw new Error('Group must contain at least one track');
    if (new Set(input.trackIds).size !== input.trackIds.length)
      throw new Error('Group members must be unique');
    return new TrackGroup(input.id, [...input.trackIds]);
  }

  commonTagIds(tracks: readonly CatalogTrack[]): string[] {
    const members = this.trackIds.map((id) => {
      const track = tracks.find((candidate) => candidate.id === id);
      if (!track) throw new Error(`Missing track ${id}`);
      return track;
    });
    if (members.length === 0) return [];
    return members[0].tagIds.filter((tagId) =>
      members.every((track) => track.tagIds.includes(tagId)),
    );
  }

  static assignTag(
    tracks: readonly CatalogTrack[],
    group: TrackGroup,
    tagId: string,
    selectedTrackIds?: readonly string[],
  ): CatalogTrack[] {
    const members = group.trackIds.map((id) => {
      const member = tracks.find((track) => track.id === id);
      if (!member) throw new Error(`Missing track ${id}`);
      return member;
    });
    const selected = selectedTrackIds ?? members.map((track) => track.id);
    if (selected.some((id) => !members.some((track) => track.id === id)))
      throw new Error('Selected tracks must belong to the group');
    return tracks.map((track) =>
      selected.includes(track.id) && group.trackIds.includes(track.id)
        ? track.assignTag(tagId)
        : track,
    );
  }

  static removeTag(
    tracks: readonly CatalogTrack[],
    group: TrackGroup,
    tagId: string,
  ): CatalogTrack[] {
    if (!tagId.trim()) throw new Error('Tag id is required');
    group.trackIds.forEach((id) => {
      const member = tracks.find((track) => track.id === id);
      if (!member) throw new Error(`Missing track ${id}`);
    });
    return tracks.map((track) =>
      group.trackIds.includes(track.id) ? track.removeTag(tagId) : track,
    );
  }
}

export const filterTracksByAllTags = (
  tracks: readonly CatalogTrack[],
  tagIds: readonly string[],
): CatalogTrack[] => {
  return tracks.filter((track) => tagIds.every((tagId) => track.tagIds.includes(tagId)));
};

export const importTrack = (input: CatalogTrackInput): CatalogTrack => {
  return CatalogTrack.create(input);
};

export const tapTempo = (timestamps: readonly number[]): number | undefined => {
  if (timestamps.length < 2 || timestamps.some((timestamp) => !Number.isFinite(timestamp)))
    return undefined;
  const intervals = timestamps.slice(1).map((timestamp, index) => timestamp - timestamps[index]);
  let lastPauseIndex = -1;
  intervals.forEach((interval, index) => {
    if (interval > 4000) lastPauseIndex = index;
  });
  const activeIntervals = intervals.slice(lastPauseIndex + 1).slice(-5);
  if (activeIntervals.length === 0 || activeIntervals.some((interval) => interval < 150))
    return undefined;
  const sorted = [...activeIntervals].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  return Math.round(60000 / median);
};
