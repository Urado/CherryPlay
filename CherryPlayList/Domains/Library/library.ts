import type { LibraryRepository, LibrarySnapshot } from './contracts';

import { CatalogTrack, Tag, TagType, TrackGroup, filterTracksByAllTags } from '.';
import type { CatalogTrackInput } from '.';

export class Library {
  private constructor(
    private readonly repository: LibraryRepository,
    private readonly catalogRef: string,
    private revision: number,
    private model: LibrarySnapshot,
  ) {}

  static async open(repository: LibraryRepository, catalogRef: string): Promise<Library> {
    const result = await repository.load(catalogRef);
    if (result.status === 'corrupt') throw new Error('Library catalog is corrupt');
    if (result.status === 'error')
      throw new Error(`Unable to load library: ${String(result.error)}`);
    if (result.status === 'found') {
      return new Library(repository, catalogRef, result.revision, structuredClone(result.snapshot));
    }
    return new Library(repository, catalogRef, 0, { tracks: [], tags: [], groups: [] });
  }

  trackBySourceRef(sourceRef: string): CatalogTrack | undefined {
    const record = this.model.tracks.find(
      (track) => track.sourceRef === sourceRef || track.sourceRefs?.includes(sourceRef),
    );
    return record ? this.toTrack(record) : undefined;
  }

  tracks(): CatalogTrack[] {
    return this.model.tracks.map((track) => this.toTrack(track));
  }

  tags(): Tag[] {
    return this.model.tags.map((tag) =>
      Tag.create({
        id: tag.id,
        name: tag.name,
        type: tag.type === 'style' ? TagType.Ordinary : (tag.type as TagType),
      }),
    );
  }

  groups(): TrackGroup[] {
    return this.model.groups.map((group) => TrackGroup.create(group));
  }

  createTag(name: string, type: TagType): Tag {
    const tag = Tag.create({ id: crypto.randomUUID(), name, type });
    const normalizedName = tag.name.toLocaleLowerCase();
    if (
      this.model.tags.some(
        (existing) => existing.name.trim().toLocaleLowerCase() === normalizedName,
      )
    )
      throw new Error('Tag name already exists');
    this.model.tags.push({ id: tag.id, name: tag.name, type: tag.type });
    return tag;
  }

  addTrack(input: CatalogTrackInput, sourceRef?: string, sourceRefs: string[] = []): CatalogTrack {
    if (
      this.model.tracks.some(
        (track) =>
          track.id === input.id ||
          this.physicalRefs(track).some((reference) =>
            (input.fileRefs ?? [input.fileRef]).includes(reference),
          ) ||
          (sourceRef !== undefined &&
            (track.sourceRef === sourceRef || track.sourceRefs?.includes(sourceRef))) ||
          sourceRefs.some(
            (reference) => track.sourceRef === reference || track.sourceRefs?.includes(reference),
          ),
      )
    ) {
      throw new Error('Track already exists');
    }
    const track = CatalogTrack.create(input);
    this.model.tracks.push({
      id: track.id,
      fileRef: track.fileRef,
      fileRefs: [...(input.fileRefs ?? [input.fileRef])],
      contentHash: input.contentHash,
      sourceRef,
      sourceRefs: [...new Set(sourceRefs.filter((reference) => reference !== sourceRef))],
      tagIds: [],
    });
    return track;
  }

  attachFileRefs(trackId: string, fileRefs: string[], contentHash?: string): void {
    const track = this.requireTrack(trackId);
    const current = this.physicalRefs(track);
    const conflicts = fileRefs.filter((reference) =>
      this.model.tracks.some(
        (candidate) => candidate.id !== trackId && this.physicalRefs(candidate).includes(reference),
      ),
    );
    if (conflicts.length > 0) throw new Error('File path already belongs to another track');
    track.fileRefs = [...new Set([...current, ...fileRefs])];
    if (fileRefs[0]) track.fileRef = fileRefs[0];
    else if (!track.fileRef && track.fileRefs.length > 0) track.fileRef = track.fileRefs[0] ?? '';
    if (contentHash !== undefined) track.contentHash = contentHash;
  }

  releaseFileRef(trackId: string, fileRef: string): void {
    const track = this.requireTrack(trackId);
    track.fileRefs = this.physicalRefs(track).filter((reference) => reference !== fileRef);
    if (track.fileRef === fileRef) track.fileRef = track.fileRefs[0] ?? '';
  }

  setContentHash(trackId: string, contentHash: string): void {
    const track = this.requireTrack(trackId);
    if (!contentHash.trim()) throw new Error('Content hash is required');
    track.contentHash = contentHash;
  }

  addSourceRefs(trackId: string, sourceRefs: string[]): void {
    const track = this.model.tracks.find((item) => item.id === trackId);
    if (!track) throw new Error('Track not found');
    const known = new Set([track.sourceRef, ...(track.sourceRefs ?? [])]);
    const conflicts = sourceRefs.filter((reference) =>
      this.model.tracks.some(
        (candidate) =>
          candidate.id !== trackId &&
          (candidate.sourceRef === reference || candidate.sourceRefs?.includes(reference)),
      ),
    );
    if (conflicts.length > 0) throw new Error('Source file already belongs to another track');
    known.delete(track.sourceRef);
    track.sourceRefs = [...new Set([...known, ...sourceRefs])].filter(
      (reference): reference is string => reference !== undefined && reference !== track.sourceRef,
    );
  }

  createTrackGroup(trackIds: string[]): TrackGroup {
    const group = TrackGroup.create({ id: crypto.randomUUID(), trackIds });
    const existingIds = new Set(this.model.tracks.map((track) => track.id));
    if (group.trackIds.some((id) => !existingIds.has(id))) throw new Error('Missing track');
    if (
      this.model.groups.some((existing) =>
        existing.trackIds.some((id) => group.trackIds.includes(id)),
      )
    ) {
      throw new Error('Track already belongs to a group');
    }
    this.model.groups.push({ id: group.id, trackIds: [...group.trackIds] });
    return group;
  }

  assignTag(trackId: string, tagId: string): void {
    const track = this.requireTrack(trackId);
    this.requireTag(tagId);
    track.tagIds = [...new Set([...track.tagIds, tagId])];
  }

  removeTag(trackId: string, tagId: string): void {
    const track = this.requireTrack(trackId);
    this.requireTag(tagId);
    const updated = this.toTrack(track).removeTag(tagId);
    track.tagIds = [...updated.tagIds];
  }

  assignTagToGroup(groupId: string, tagId: string, selectedTrackIds?: string[]): void {
    const group = this.requireGroup(groupId);
    this.requireTag(tagId);
    const updated = TrackGroup.assignTag(
      this.tracks(),
      TrackGroup.create(group),
      tagId,
      selectedTrackIds,
    );
    for (const track of updated) {
      const record = this.model.tracks.find((item) => item.id === track.id);
      if (record) record.tagIds = [...track.tagIds];
    }
  }

  removeTagFromGroup(groupId: string, tagId: string): void {
    const group = this.requireGroup(groupId);
    this.requireTag(tagId);
    const updated = TrackGroup.removeTag(this.tracks(), TrackGroup.create(group), tagId);
    for (const track of updated) {
      const record = this.model.tracks.find((item) => item.id === track.id);
      if (record && group.trackIds.includes(track.id)) record.tagIds = [...track.tagIds];
    }
  }

  setBpm(trackId: string, bpm: number): void {
    const track = this.requireTrack(trackId);
    track.bpm = this.toTrack(track).setBpm(bpm).bpm;
  }

  setTempoCandidates(
    trackId: string,
    candidates: Array<{ bpm: number; timeSignature: string; tpm?: number }>,
  ): void {
    const track = this.requireTrack(trackId);
    const updatedCandidates = this.toTrack(track).setTempoCandidates(candidates).tempoCandidates;
    track.tempoCandidates = updatedCandidates === undefined ? undefined : [...updatedCandidates];
  }

  setTpm(trackId: string, tpm: number): void {
    const track = this.requireTrack(trackId);
    track.tpm = this.toTrack(track).setTpm(tpm).tpm;
  }

  setTimeSignature(trackId: string, timeSignature: string): void {
    const track = this.requireTrack(trackId);
    track.timeSignature = this.toTrack(track).setTimeSignature(timeSignature).timeSignature;
  }

  commonTagIds(groupId: string): string[] {
    return TrackGroup.create(this.requireGroup(groupId)).commonTagIds(this.tracks());
  }

  filterByAllTags(tagIds: string[]): CatalogTrack[] {
    tagIds.forEach((tagId) => this.requireTag(tagId));
    return filterTracksByAllTags(this.tracks(), tagIds);
  }

  async save(): Promise<void> {
    const result = await this.repository.save(
      this.catalogRef,
      structuredClone(this.model),
      this.revision,
    );
    if (result.status !== 'saved') throw new Error(`Unable to save library: ${result.status}`);
    this.revision = result.revision;
  }

  restore(snapshot: LibrarySnapshot, revision: number): void {
    this.model = structuredClone(snapshot);
    this.revision = revision;
  }

  snapshot(): LibrarySnapshot {
    return structuredClone(this.model);
  }

  get currentRevision(): number {
    return this.revision;
  }

  private physicalRefs(track: LibrarySnapshot['tracks'][number]): string[] {
    return track.fileRefs ?? [track.fileRef];
  }

  private requireTrack(id: string) {
    const track = this.model.tracks.find((item) => item.id === id);
    if (!track) throw new Error('Track not found');
    return track;
  }

  private requireTag(id: string) {
    const tag = this.model.tags.find((item) => item.id === id);
    if (!tag) throw new Error('Tag not found');
    return tag;
  }

  private requireGroup(id: string) {
    const group = this.model.groups.find((item) => item.id === id);
    if (!group) throw new Error('Group not found');
    return group;
  }

  private toTrack(record: LibrarySnapshot['tracks'][number]): CatalogTrack {
    const track = record.tagIds.reduce(
      (current, tagId) => current.assignTag(tagId),
      CatalogTrack.create(record),
    );
    const withBpm = record.bpm === undefined ? track : track.setBpm(record.bpm);
    const withTimeSignature =
      record.timeSignature === undefined ? withBpm : withBpm.setTimeSignature(record.timeSignature);
    const withTpm =
      record.tpm === undefined ? withTimeSignature : withTimeSignature.setTpm(record.tpm);
    return record.tempoCandidates === undefined
      ? withTpm
      : withTpm.setTempoCandidates(record.tempoCandidates);
  }
}
