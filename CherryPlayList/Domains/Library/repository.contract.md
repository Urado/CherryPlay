# Library repository contract

This contract describes the infrastructure boundary for the standalone Library module. The catalog file is the persistence unit selected by the user. Domain aggregates are tracks, tags, and optional track groups. Repository operations must preserve their identities and references.

## Required behavior

- `load(catalogRef)` returns the persisted library state for that exact catalog reference.
- Loading a missing catalog reports a distinct not-found result and does not create files implicitly.
- `save(catalogRef, state, expectedRevision)` persists a complete valid state atomically. On success it returns a new revision.
- A stale expected revision reports a conflict and leaves the persisted state unchanged.
- A write failure leaves the previous persisted state readable and does not report success.
- A save rejects duplicate entity IDs and tag names (case-insensitive within one catalog), dangling tag references, group references to missing tracks, empty groups, invalid tag types, and invalid persisted BPM and TPM values. File-reference strings are unique within a track and across tracks; a non-empty `fileRefs` list includes the primary `fileRef`. An explicit empty `fileRefs` list denotes no active audio path, and the domain clears the primary `fileRef` when the last path is released. A provided `contentHash` must be non-empty. The legacy persisted type `style` remains readable as `Обычный`.
- Load validates persisted data and reports corruption without returning a partial catalog.
- Serialization and reload preserve track IDs, the primary `fileRef`, optional multiple physical `fileRefs` (root-scan references are relative to the catalog root), optional byte-content hash, BPM, optional musical time signature, optional positive finite TPM (bars per minute), optional ordered tempo candidates (at most five positive whole-number BPM and valid time-signature pairs, each with optional positive finite TPM), tag types and assignments, optional group membership, and group membership IDs. Catalogs without a time signature remain valid; invalid time signatures are rejected. Legacy tracks with only `fileRef` remain readable.
- Empty catalog state is valid. Tracks may be ungrouped. Groups have at least one member.
- Concurrent saves using the same expected revision allow at most one success.

## Proposed interface

```ts
interface LibraryRepository {
  load(catalogRef: string): Promise<LoadResult>;
  save(catalogRef: string, snapshot: LibrarySnapshot, expectedRevision: number): Promise<SaveResult>;
}
```

`LibrarySnapshot` is a transport type for persistent state rather than a domain aggregate. `LoadResult` distinguishes found, not found, corrupt and storage failure. `SaveResult` distinguishes saved, revision conflict, invalid snapshot and storage failure. The interface remains independent of filesystem, cloud drive and UI packages.

## Test cases

1. Loading a saved catalog reconstructs all domain state and returns the current revision.
2. Loading a missing catalog returns not found without creating it.
3. Saving an empty library and loading it succeeds.
4. Saving a track preserves its unique file reference and unset BPM.
5. Saving and loading BPM and tag assignments preserves their values and tag display types.
6. Saving and loading a track group preserves membership and computed common tags.
7. An ungrouped track round-trips successfully.
8. Duplicate track IDs are rejected without changing the last saved catalog.
9. Duplicate tag IDs are rejected without changing the last saved catalog.
10. A track referencing a missing tag is rejected.
11. A group referencing a missing track is rejected.
12. Invalid BPM values in persisted input are reported as corruption or invalid state, with no partial result.
13. Corrupt serialized data does not return a partial catalog.
14. A storage write error keeps the previous catalog readable and returns failure.
15. A stale revision cannot overwrite newer catalog data.
16. Two concurrent saves against one revision produce at most one success.
17. Repeating an identical save is well-defined and does not duplicate entities.
18. Saving and loading multiple relative file references and a content hash preserves every path and the track identity.
19. Duplicate file-reference strings within one track or across tracks are rejected without changing the persisted catalog.
