import { Button, Disclosure } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useLayoutEffect, useState } from 'react';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';

import type { LibraryTagType, LibraryTrack } from './libraryData';
import type { LibraryScanPreview } from './libraryDomainStore';
import { LibraryWorkflowDialog } from './LibraryWorkflowDialog';
import { getLibraryWorkflowProgressPresentation } from './libraryWorkflowProgress';
import { LibraryWorkflowResults, LibraryWorkflowResultsSection } from './LibraryWorkflowResults';
import { LibraryWorkflowTagGroups } from './LibraryWorkflowTagGroups';
import { LibraryWorkflowTrackRow } from './LibraryWorkflowTrackRow';
import { useLibraryWorkflowRowDensity } from './useLibraryWorkflowRowDensity';
import './LibraryScanReview.css';

interface Progress {
  stage?: 'files' | 'bpm';
  processed: number;
  total: number;
  currentPath: string;
}

interface Props {
  active: boolean;
  preview: LibraryScanPreview | null;
  scanning: boolean;
  applying: boolean;
  progress: Progress;
  error: string | null;
  workspaceId: WorkspaceId;
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  existingTagsByTrackId?: Readonly<Record<string, readonly string[]>>;
  tempoByTrackId?: Readonly<
    Record<string, { bpm?: number; tpm?: number; timeSignature?: string } | undefined>
  >;
  onCancelScan: () => void;
  onClose: () => void;
  onFinishEmpty?: () => void;
  onRescan: () => void;
  onApply: (plan: LibraryScanPlan) => void;
}

const EMPTY_EXISTING_TAGS: Readonly<Record<string, readonly string[]>> = Object.freeze({});

const clonePlan = (plan: LibraryScanPlan): LibraryScanPlan => ({
  tags: plan.tags.map((tag) => ({ ...tag })),
  tracks: plan.tracks.map((change) => ({
    ...change,
    fileRefs: [...change.fileRefs],
    tagNames: [...change.tagNames],
  })),
});

const normalizeFileRef = (fileRef: string): string => fileRef.replace(/[\\/]/g, '/');
const fileName = (fileRef: string): string => fileRef.split(/[\\/]/).pop() ?? fileRef;
const tagNameKey = (name: string) => name.toLocaleLowerCase();
const planRowCountLabel = (count: number): string => {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun =
    lastTwo >= 11 && lastTwo <= 14
      ? 'строк плана'
      : last === 1
        ? 'строка плана'
        : last >= 2 && last <= 4
          ? 'строки плана'
          : 'строк плана';
  return `${count} ${noun}`;
};
export const LibraryScanReview: React.FC<Props> = ({
  active,
  preview,
  scanning,
  applying,
  progress,
  error,
  workspaceId,
  tagTypesByName,
  existingTagsByTrackId = EMPTY_EXISTING_TAGS,
  tempoByTrackId = {},
  onCancelScan,
  onClose,
  onFinishEmpty,
  onRescan,
  onApply,
}) => {
  const [draftPlan, setDraftPlan] = useState<LibraryScanPlan | null>(null);
  const [disabledProposalNames, setDisabledProposalNames] = useState<string[]>([]);
  const [rowTagOverrides, setRowTagOverrides] = useState<
    Record<string, { name: string; selected: boolean }>
  >({});
  const [manualTagNames, setManualTagNames] = useState<string[]>([]);
  const [disabledManualTagNames, setDisabledManualTagNames] = useState<string[]>([]);
  const [draftTagTypes, setDraftTagTypes] = useState<Record<string, LibraryTagType>>({});
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [openDetailsRowId, setOpenDetailsRowId] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<string[]>([]);
  const [focusAfterMove, setFocusAfterMove] = useState<{
    trackIndex: number;
    rowId: string;
  } | null>(null);
  const basePlan = preview?.plan ?? null;
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });
  const { density, containerRef } = useLibraryWorkflowRowDensity();

  useEffect(() => {
    setDraftPlan(basePlan ? clonePlan(basePlan) : null);
    setDisabledProposalNames([]);
    setRowTagOverrides({});
    setManualTagNames([]);
    setDisabledManualTagNames([]);
    setDraftTagTypes({});
    setSelectedCandidateId(null);
    setOpenDetailsRowId(null);
    setFocusAfterMove(null);
    setCollapsedSections([]);
  }, [basePlan]);

  const proposalNames = basePlan?.tags.map((tag) => tag.name) ?? [];
  const disabledProposalSet = new Set(
    disabledProposalNames.map((name) => name.toLocaleLowerCase()),
  );
  const disabledManualSet = new Set(disabledManualTagNames);
  const selectedManualSet = new Set(
    manualTagNames.map(tagNameKey).filter((key) => !disabledManualSet.has(key)),
  );
  const catalogTypes = new Map(
    Object.entries(tagTypesByName).map(([name, type]) => [tagNameKey(name), type]),
  );
  const proposalTypes = new Map(
    (basePlan?.tags ?? []).map((tag) => [tagNameKey(tag.name), tag.type]),
  );
  const visibleTagNames = [...proposalNames, ...manualTagNames];
  const knownTagNames = [...Object.keys(tagTypesByName), ...visibleTagNames];
  const availableTagNames = [
    ...new Map(knownTagNames.map((name) => [tagNameKey(name), name])).values(),
  ];
  const getDraftTagType = (name: string): LibraryTagType => {
    const key = tagNameKey(name);
    return (
      catalogTypes.get(key) ??
      draftTagTypes[key] ??
      (proposalTypes.get(key) === 'Танец' ? 'dance' : 'general')
    );
  };
  const rowTagTypes = Object.fromEntries(
    knownTagNames.map((name) => [name, getDraftTagType(name)]),
  );
  const plan = draftPlan
    ? (() => {
        const tracks = draftPlan.tracks.map((change, trackIndex) => {
          const sourceChange = basePlan?.tracks[trackIndex] ?? change;
          const sourceNames = new Set(
            sourceChange.tagNames.map((name) => name.toLocaleLowerCase()),
          );
          const candidateNames = new Map<string, string>();
          const rowAddedNames = Object.entries(rowTagOverrides)
            .filter(([key, override]) => key.startsWith(`${trackIndex}:`) && override.selected)
            .map(([, override]) => override.name);
          for (const name of [...sourceChange.tagNames, ...manualTagNames, ...rowAddedNames]) {
            candidateNames.set(name.toLocaleLowerCase(), name);
          }
          const tagNames = Array.from(candidateNames.values()).filter((name) => {
            const key = `${trackIndex}:${name.toLocaleLowerCase()}`;
            const override = rowTagOverrides[key]?.selected;
            if (override !== undefined) return override;
            return (
              (sourceNames.has(name.toLocaleLowerCase()) &&
                !disabledProposalSet.has(name.toLocaleLowerCase())) ||
              selectedManualSet.has(tagNameKey(name))
            );
          });
          return { ...change, tagNames };
        });
        const activeNames = new Set(
          tracks.flatMap((change) => change.tagNames.map((name) => name.toLocaleLowerCase())),
        );
        const tags = visibleTagNames
          .filter((name) => activeNames.has(tagNameKey(name)))
          .map((name) => ({ name, type: getDraftTagType(name) === 'dance' ? 'Танец' : 'Обычный' }));
        return { ...draftPlan, tags, tracks };
      })()
    : null;
  const effectivePlan = plan
    ? {
        ...plan,
        tracks: plan.tracks.map((change) => {
          const retainedTags =
            change.kind === 'attach-path' ||
            change.kind === 'tempo' ||
            (change.kind === 'changed-path' && change.resolution === 'same-track');
          if (!retainedTags || !change.existingTrackId) return change;
          const existing = new Set(
            (existingTagsByTrackId[change.existingTrackId] ?? []).map((name) =>
              name.toLocaleLowerCase(),
            ),
          );
          return {
            ...change,
            tagNames: change.tagNames.filter((name) => !existing.has(name.toLocaleLowerCase())),
          };
        }),
      }
    : null;
  const scanSections = [
    {
      id: 'new',
      label: 'Новые треки',
      includes: (
        _change: LibraryScanPlan['tracks'][number],
        effective: LibraryScanPlan['tracks'][number],
      ) =>
        !(
          effective.existingTrackId &&
          (effective.kind === 'attach-path' ||
            effective.kind === 'tempo' ||
            (effective.kind === 'changed-path' && effective.resolution === 'same-track'))
        ),
    },
    {
      id: 'updated',
      label: 'Новые теги для существующих треков',
      includes: (
        _change: LibraryScanPlan['tracks'][number],
        effective: LibraryScanPlan['tracks'][number],
      ) =>
        Boolean(
          effective.existingTrackId &&
          (effective.kind === 'attach-path' ||
            effective.kind === 'tempo' ||
            (effective.kind === 'changed-path' && effective.resolution === 'same-track')) &&
          effective.tagNames.length > 0,
        ),
    },
    {
      id: 'other',
      label: 'Другие изменения',
      includes: (
        _change: LibraryScanPlan['tracks'][number],
        effective: LibraryScanPlan['tracks'][number],
      ) =>
        Boolean(
          effective.existingTrackId &&
          (effective.kind === 'attach-path' ||
            effective.kind === 'tempo' ||
            (effective.kind === 'changed-path' && effective.resolution === 'same-track')) &&
          effective.tagNames.length === 0,
        ),
    },
  ] as const;
  const basenameCounts = new Map<string, number>();
  for (const change of plan?.tracks ?? []) {
    const name = fileName(change.fileRefs[0] ?? '').toLocaleLowerCase();
    basenameCounts.set(name, (basenameCounts.get(name) ?? 0) + 1);
  }

  const focusSectionId =
    focusAfterMove && plan && effectivePlan
      ? scanSections.find((section) =>
          section.includes(
            plan.tracks[focusAfterMove.trackIndex],
            effectivePlan.tracks[focusAfterMove.trackIndex],
          ),
        )?.id
      : undefined;

  useLayoutEffect(() => {
    if (!focusAfterMove) return;
    const target = document.getElementById(`library-scan-details-${focusAfterMove.trackIndex}`);
    if (!target) return;
    target.focus();
    if (focusSectionId)
      setCollapsedSections((current) => current.filter((id) => id !== focusSectionId));
    setFocusAfterMove(null);
  }, [focusAfterMove, focusSectionId]);

  const canApplyTagToChange = (change: LibraryScanPlan['tracks'][number], tagName: string) => {
    const retainsTags =
      change.kind === 'attach-path' ||
      change.kind === 'tempo' ||
      (change.kind === 'changed-path' && change.resolution === 'same-track');
    if (!retainsTags || !change.existingTrackId) return true;
    return !(existingTagsByTrackId[change.existingTrackId] ?? []).some(
      (name) => name.toLocaleLowerCase() === tagName.toLocaleLowerCase(),
    );
  };

  const proposalStates = new Map(
    proposalNames.map((name) => {
      const key = tagNameKey(name);
      let checked = false;
      let eligible = false;
      (basePlan?.tracks ?? []).forEach((change, trackIndex) => {
        if (
          !change.tagNames.some((tag) => tagNameKey(tag) === key) ||
          !canApplyTagToChange(plan?.tracks[trackIndex] ?? change, name)
        )
          return;
        eligible = true;
        checked ||=
          rowTagOverrides[`${trackIndex}:${key}`]?.selected ?? !disabledProposalSet.has(key);
      });
      return [key, { checked, disabled: !eligible }] as const;
    }),
  );
  const enabledProposalCount = [...proposalStates.values()].filter(({ checked }) => checked).length;

  const toggleTag = (trackIndex: number, tagName: string, selected: boolean) => {
    const rowId = `${plan?.tracks[trackIndex]?.contentHash ?? ''}:${plan?.tracks[trackIndex]?.fileRefs[0] ?? ''}`;
    const effectiveTags = effectivePlan?.tracks[trackIndex]?.tagNames ?? [];
    if (!selected && effectiveTags.length === 1 && openDetailsRowId === rowId) {
      setFocusAfterMove({ trackIndex, rowId });
      setOpenDetailsRowId(null);
    }
    setRowTagOverrides((current) => ({
      ...current,
      [`${trackIndex}:${tagName.toLocaleLowerCase()}`]: { name: tagName, selected },
    }));
  };
  const toggleProposal = (tagName: string, selected: boolean) => {
    const normalized = tagName.toLocaleLowerCase();
    setDisabledProposalNames((current) =>
      selected
        ? current.filter((name) => name.toLocaleLowerCase() !== normalized)
        : current.some((name) => name.toLocaleLowerCase() === normalized)
          ? current
          : [...current, tagName],
    );
  };
  const toggleTopTag = (name: string, selected: boolean) => {
    const key = tagNameKey(name);
    if (proposalStates.has(key)) {
      toggleProposal(name, selected);
      return;
    }
    setDisabledManualTagNames((current) =>
      selected ? current.filter((entry) => entry !== key) : [...current, key],
    );
  };
  const addManualTag = (name: string, type?: LibraryTagType) => {
    setManualTagNames((current) => [...current, name]);
    if (type) setDraftTagTypes((current) => ({ ...current, [tagNameKey(name)]: type }));
  };
  const moveToDances = (name: string) => {
    setDraftTagTypes((current) => ({ ...current, [tagNameKey(name)]: 'dance' }));
  };

  const setResolution = (trackIndex: number, resolution: 'new-track' | 'same-track') => {
    const rowId = `${plan?.tracks[trackIndex]?.contentHash ?? ''}:${plan?.tracks[trackIndex]?.fileRefs[0] ?? ''}`;
    if (openDetailsRowId === rowId) {
      setFocusAfterMove({ trackIndex, rowId });
      setOpenDetailsRowId(null);
    }
    setDraftPlan((current) => {
      if (!current) return current;
      return {
        ...current,
        tracks: current.tracks.map((change, index) =>
          index === trackIndex ? { ...change, resolution } : change,
        ),
      };
    });
  };

  const progressPresentation = getLibraryWorkflowProgressPresentation(
    progress.stage ?? 'files',
    progress.processed,
    progress.total,
  );
  const progressContent = scanning
    ? {
        ...progressPresentation,
        processed: progress.processed,
        total: progress.total,
        currentPath: progress.currentPath,
        action: (
          <Button variant="secondary" size="sm" onClick={onCancelScan} disabled={applying}>
            Отменить сканирование
          </Button>
        ),
      }
    : undefined;

  const footer = !scanning ? (
    <>
      {(!preview || preview.plan.tracks.length > 0) && (
        <Button variant="secondary" size="sm" disabled={applying} onClick={onClose}>
          Отмена
        </Button>
      )}
      {preview && preview.plan.tracks.length > 0 ? (
        <Button
          variant="primary"
          size="sm"
          disabled={applying}
          onClick={() => effectivePlan && onApply(effectivePlan)}
        >
          {applying ? 'Применение…' : 'Применить'}
        </Button>
      ) : preview ? (
        <Button variant="primary" size="sm" disabled={applying} onClick={onFinishEmpty ?? onClose}>
          Готово
        </Button>
      ) : (
        <Button variant="secondary" size="sm" onClick={onRescan}>
          Пересканировать
        </Button>
      )}
    </>
  ) : undefined;

  const playCandidate = (track: LibraryTrack) => {
    const filePath = track.audioFilePath;
    if (!filePath) return;
    void startPlayback({ id: `library-workflow-${filePath}`, path: filePath, name: track.title });
  };

  return (
    <LibraryWorkflowDialog
      open={active}
      title={scanning ? 'Сканирование библиотеки' : 'Проверка изменений'}
      headerContent={
        !scanning && preview ? (
          <>
            <p>
              Найдено аудиофайлов: {preview.fileCount} ·{' '}
              {planRowCountLabel(plan?.tracks.length ?? 0)}
              {(plan?.tracks.length ?? 0) > 0 &&
                '. Несколько файлов могут относиться к одному треку.'}
            </p>
            <p role="status" hidden={(effectivePlan?.tracks.length ?? 0) === 0}>
              {applying ? 'Применяется весь план…' : 'Будет применён весь план.'}
            </p>
          </>
        ) : undefined
      }
      progress={progressContent}
      error={error}
      errors={
        preview
          ? {
              label: 'Ошибки сканирования',
              heading: 'Не удалось обработать',
              items: preview.scanErrors.map(({ path, error: message }) => ({ path, message })),
            }
          : undefined
      }
      footer={footer}
    >
      {!scanning && plan && plan.tracks.length === 0 && (
        <p className="library-scan-review__empty">
          {preview?.fileCount === 0
            ? preview.scanErrors.length > 0
              ? 'Не удалось проверить аудиофайлы.'
              : 'Аудиофайлы не найдены.'
            : (preview?.scanErrors.length ?? 0) > 0
              ? 'В прочитанных аудиофайлах изменений нет.'
              : 'Новых изменений нет.'}
        </p>
      )}
      {!scanning && plan && plan.tracks.length > 0 && (
        <>
          <Disclosure
            className="library-scan-review__tag-disclosure"
            title="Предложенные теги"
            summary={`${enabledProposalCount} включено`}
            defaultExpanded={proposalNames.length <= 8}
          >
            <LibraryWorkflowTagGroups
              ariaLabel="Предложенные теги"
              tags={visibleTagNames}
              availableTagNames={availableTagNames}
              tagTypesByName={rowTagTypes}
              getToggleState={(name) =>
                proposalStates.get(tagNameKey(name)) ?? {
                  checked: selectedManualSet.has(tagNameKey(name)),
                }
              }
              onToggle={toggleTopTag}
              onAdd={addManualTag}
              onCreate={addManualTag}
              canChangeType={(name) => !catalogTypes.has(tagNameKey(name))}
              onMoveToDances={moveToDances}
              bulkAction={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDisabledProposalNames(proposalNames)}
                >
                  Отключить все предложения
                </Button>
              }
            />
          </Disclosure>
          <LibraryWorkflowResults containerRef={containerRef}>
            {scanSections.map((section) => {
              const rows = plan.tracks
                .map((change, trackIndex) => ({ change, trackIndex }))
                .filter(({ change, trackIndex }) =>
                  section.includes(change, effectivePlan?.tracks[trackIndex] ?? change),
                );
              if (rows.length === 0) return null;
              const summaryItems =
                section.id === 'other'
                  ? [
                      {
                        label: 'Новые пути',
                        count: rows.filter(({ change }) => change.kind === 'attach-path').length,
                      },
                      {
                        label: 'Изменённые пути',
                        count: rows.filter(({ change }) => change.kind === 'changed-path').length,
                      },
                      {
                        label: 'BPM',
                        count: rows.filter(({ change }) => change.kind === 'tempo').length,
                      },
                    ].filter(({ count }) => count > 0)
                  : [];
              return (
                <LibraryWorkflowResultsSection
                  key={section.id}
                  label={section.label}
                  hasExistingTags={rows.some(({ change }) =>
                    Boolean(
                      change.existingTrackId &&
                      (existingTagsByTrackId[change.existingTrackId]?.length ?? 0) > 0,
                    ),
                  )}
                  summaryItems={summaryItems}
                  expanded={
                    !collapsedSections.includes(section.id) || focusSectionId === section.id
                  }
                  onExpandedChange={(expanded) =>
                    setCollapsedSections((current) =>
                      expanded
                        ? current.filter((id) => id !== section.id)
                        : [...current, section.id],
                    )
                  }
                  pinnedKey={openDetailsRowId ?? focusAfterMove?.rowId}
                >
                  {rows.map(({ change, trackIndex }) => {
                    const suggestions = basePlan?.tracks[trackIndex]?.tagNames ?? [];
                    const fileRef = change.fileRefs[0] ?? '';
                    const rowId = change.contentHash + ':' + fileRef;
                    const radioName = `library-scan-resolution-${trackIndex}`;
                    const selectedTags = new Set(
                      change.tagNames.map((name) => name.toLocaleLowerCase()),
                    );
                    const existingTagNames = change.existingTrackId
                      ? [...(existingTagsByTrackId[change.existingTrackId] ?? [])]
                      : [];
                    const shouldRetainExistingTags =
                      change.kind === 'attach-path' ||
                      change.kind === 'tempo' ||
                      (change.kind === 'changed-path' && change.resolution === 'same-track');
                    const knownTempo =
                      shouldRetainExistingTags && change.existingTrackId
                        ? tempoByTrackId[change.existingTrackId]
                        : undefined;
                    const existingTagSet = new Set(
                      existingTagNames.map((name) => name.toLocaleLowerCase()),
                    );
                    const addedTagNames = shouldRetainExistingTags
                      ? change.tagNames.filter(
                          (name) => !existingTagSet.has(name.toLocaleLowerCase()),
                        )
                      : change.tagNames;
                    const detailsPaths =
                      change.kind !== 'new-track' ||
                      change.fileRefs.length > 1 ||
                      (basenameCounts.get(fileName(fileRef).toLocaleLowerCase()) ?? 0) > 1
                        ? change.fileRefs
                        : null;
                    return (
                      <div className="library-scan-review__entry" key={rowId}>
                        <LibraryWorkflowTrackRow
                          fileRef={fileRef}
                          playablePath={
                            preview?.playablePathsByFileRef?.[normalizeFileRef(fileRef)]
                          }
                          tagNames={addedTagNames}
                          proposedTempo={
                            knownTempo?.bpm === undefined ? change.tempoCandidates?.[0] : undefined
                          }
                          onRemoveTempo={() =>
                            setDraftPlan((current) =>
                              current
                                ? {
                                    ...current,
                                    tracks: current.tracks.map((item, index) =>
                                      index === trackIndex
                                        ? { ...item, tempoCandidates: undefined }
                                        : item,
                                    ),
                                  }
                                : current,
                            )
                          }
                          bpm={knownTempo?.bpm}
                          tpm={knownTempo?.tpm}
                          timeSignature={knownTempo?.timeSignature}
                          existingTagNames={existingTagNames}
                          tagTypesByName={rowTagTypes}
                          isSelected={selectedCandidateId === rowId}
                          onSelect={() => setSelectedCandidateId(rowId)}
                          isActive={
                            activeTrackId ===
                            `library-workflow-${preview?.playablePathsByFileRef?.[normalizeFileRef(fileRef)]}`
                          }
                          isPlaying={
                            activeTrackId ===
                              `library-workflow-${preview?.playablePathsByFileRef?.[normalizeFileRef(fileRef)]}` &&
                            playerStatus === 'playing'
                          }
                          onPlay={playCandidate}
                          onPause={pausePlayback}
                          detailsOpen={openDetailsRowId === rowId}
                          onDetailsOpenChange={(isOpen) =>
                            setOpenDetailsRowId(isOpen ? rowId : null)
                          }
                          detailsButtonId={`library-scan-details-${trackIndex}`}
                          availableTagNames={Array.from(
                            new Set([...suggestions, ...manualTagNames]),
                          ).filter(
                            (name) =>
                              !shouldRetainExistingTags ||
                              !existingTagSet.has(name.toLocaleLowerCase()),
                          )}
                          onToggleTag={(tagName) =>
                            toggleTag(
                              trackIndex,
                              tagName,
                              !selectedTags.has(tagName.toLocaleLowerCase()),
                            )
                          }
                          info={
                            change.kind === 'changed-path'
                              ? 'Изменён путь'
                              : change.kind === 'tempo'
                                ? 'BPM'
                                : change.kind === 'attach-path'
                                  ? 'Новый путь'
                                  : 'Новый трек'
                          }
                          density={density}
                          detailsSummary={
                            detailsPaths
                              ? detailsPaths.length > 1
                                ? `${detailsPaths.length} файла`
                                : undefined
                              : undefined
                          }
                          details={
                            <>
                              {detailsPaths ? (
                                <ul className="library-scan-review__paths">
                                  {detailsPaths.map((path) => (
                                    <li key={path}>
                                      <code>{path}</code>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <code>{fileRef}</code>
                              )}
                              {change.kind === 'changed-path' && (
                                <div className="library-scan-review__resolution-group">
                                  <span className="library-scan-review__status">
                                    Требуется решение
                                  </span>
                                  <div
                                    className="library-scan-review__resolutions"
                                    role="group"
                                    aria-label="Решение для изменившегося пути"
                                  >
                                    <label>
                                      <input
                                        type="radio"
                                        name={radioName}
                                        checked={(change.resolution ?? 'new-track') === 'new-track'}
                                        onChange={() => setResolution(trackIndex, 'new-track')}
                                      />
                                      Новый трек
                                    </label>
                                    <label>
                                      <input
                                        type="radio"
                                        name={radioName}
                                        checked={change.resolution === 'same-track'}
                                        onChange={() => setResolution(trackIndex, 'same-track')}
                                      />
                                      Тот же трек
                                    </label>
                                  </div>
                                </div>
                              )}
                            </>
                          }
                        />
                      </div>
                    );
                  })}
                </LibraryWorkflowResultsSection>
              );
            })}
          </LibraryWorkflowResults>
        </>
      )}
    </LibraryWorkflowDialog>
  );
};
