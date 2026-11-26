import { Button, Disclosure } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { Chip } from '@shared/components';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useLayoutEffect, useState } from 'react';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';

import type { LibraryTagType, LibraryTrack } from './libraryData';
import type { LibraryScanPreview } from './libraryDomainStore';
import { LibraryTagPicker } from './LibraryTagPicker';
import { LibraryWorkflowDialog } from './LibraryWorkflowDialog';
import { LibraryWorkflowTrackRow } from './LibraryWorkflowTrackRow';
import { useLibraryWorkflowRowDensity } from './useLibraryWorkflowRowDensity';
import { VirtualScanRows } from './VirtualScanRows';
import './LibraryScanReview.css';

interface Progress {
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
  onCancelScan: () => void;
  onClose: () => void;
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
const pathCountLabel = (count: number): string => {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun =
    lastTwo >= 11 && lastTwo <= 14
      ? 'путей'
      : last === 1
        ? 'путь'
        : last >= 2 && last <= 4
          ? 'пути'
          : 'путей';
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
  onCancelScan,
  onClose,
  onRescan,
  onApply,
}) => {
  const [draftPlan, setDraftPlan] = useState<LibraryScanPlan | null>(null);
  const [disabledProposalNames, setDisabledProposalNames] = useState<string[]>([]);
  const [rowTagOverrides, setRowTagOverrides] = useState<
    Record<string, { name: string; selected: boolean }>
  >({});
  const [manualTagNames, setManualTagNames] = useState<string[]>([]);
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
    setSelectedCandidateId(null);
    setOpenDetailsRowId(null);
    setFocusAfterMove(null);
    setCollapsedSections([]);
  }, [basePlan]);

  const proposalNames = basePlan?.tags.map((tag) => tag.name) ?? [];
  const disabledProposalSet = new Set(
    disabledProposalNames.map((name) => name.toLocaleLowerCase()),
  );
  const previewTagTypes = Object.fromEntries(
    (basePlan?.tags ?? []).map((tag) => [tag.name, tag.type === 'Танец' ? 'dance' : 'general']),
  );
  const rowTagTypes = { ...previewTagTypes, ...tagTypesByName };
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
              manualTagNames.some(
                (manual) => manual.toLocaleLowerCase() === name.toLocaleLowerCase(),
              )
            );
          });
          return { ...change, tagNames };
        });
        const activeNames = new Set(
          tracks.flatMap((change) => change.tagNames.map((name) => name.toLocaleLowerCase())),
        );
        const tags = draftPlan.tags.filter((tag) => activeNames.has(tag.name.toLocaleLowerCase()));
        for (const name of manualTagNames) {
          if (!activeNames.has(name.toLocaleLowerCase())) continue;
          if (tags.some((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
            continue;
          const type = rowTagTypes[name] === 'dance' ? 'Танец' : 'Обычный';
          tags.push({ name, type });
        }
        return { ...draftPlan, tags, tracks };
      })()
    : null;
  const effectivePlan = plan
    ? {
        ...plan,
        tracks: plan.tracks.map((change) => {
          const retainedTags =
            change.kind === 'attach-path' ||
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
      (change.kind === 'changed-path' && change.resolution === 'same-track');
    if (!retainsTags || !change.existingTrackId) return true;
    return !(existingTagsByTrackId[change.existingTrackId] ?? []).some(
      (name) => name.toLocaleLowerCase() === tagName.toLocaleLowerCase(),
    );
  };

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
  const toggleManualTag = (tagName: string) => {
    const normalized = tagName.toLocaleLowerCase();
    setManualTagNames((current) =>
      current.some((name) => name.toLocaleLowerCase() === normalized)
        ? current.filter((name) => name.toLocaleLowerCase() !== normalized)
        : [...current, tagName],
    );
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

  const progressContent = scanning
    ? {
        message: progress.total
          ? `Обработано ${progress.processed} из ${progress.total}`
          : 'Подсчёт файлов…',
        processed: progress.processed,
        total: progress.total,
        ariaLabel: progress.total > 0 ? 'Прогресс сканирования' : 'Сканирование папок',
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
      <Button variant="secondary" size="sm" disabled={applying} onClick={onClose}>
        Отмена
      </Button>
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
        <Button variant="primary" size="sm" disabled={applying} onClick={onClose}>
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
          <p>
            Найдено аудиофайлов: {preview.fileCount}. Треков с изменениями:{' '}
            {plan?.tracks.length ?? 0}. Применяются все изменения.
          </p>
        ) : undefined
      }
      progress={progressContent}
      error={error}
      errors={
        preview
          ? {
              label: 'Ошибки сканирования',
              heading: 'Не удалось прочитать',
              items: preview.scanErrors.map(({ path, error: message }) => ({ path, message })),
            }
          : undefined
      }
      footer={footer}
    >
      {!scanning && plan && plan.tracks.length === 0 && (
        <p className="library-scan-review__empty">Новых изменений нет.</p>
      )}
      {!scanning && plan && plan.tracks.length > 0 && (
        <>
          <section className="library-workflow-top-tags" aria-label="Теги">
            <h3>Теги</h3>
            <div
              className="library-workflow-top-tags__section"
              role="group"
              aria-label="Предложенные теги"
            >
              <div className="library-workflow-top-tags__heading">
                <strong>Предложенные теги</strong>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDisabledProposalNames(proposalNames)}
                >
                  Отключить все предложения
                </Button>
              </div>
              <div className="library-workflow-top-tags__items">
                {proposalNames.map((name) => {
                  const normalized = name.toLocaleLowerCase();
                  const activeCount = (basePlan?.tracks ?? []).filter((change, trackIndex) => {
                    if (
                      !change.tagNames.some((tag) => tag.toLocaleLowerCase() === normalized) ||
                      !canApplyTagToChange(plan.tracks[trackIndex] ?? change, name)
                    )
                      return false;
                    const override = rowTagOverrides[`${trackIndex}:${normalized}`]?.selected;
                    return override ?? !disabledProposalSet.has(normalized);
                  }).length;
                  const hasEligiblePlacement = (basePlan?.tracks ?? []).some(
                    (change, index) =>
                      change.tagNames.some((tag) => tag.toLocaleLowerCase() === normalized) &&
                      canApplyTagToChange(plan.tracks[index] ?? change, name),
                  );
                  return (
                    <label className="library-workflow-top-tags__option" key={normalized}>
                      <input
                        type="checkbox"
                        checked={activeCount > 0}
                        disabled={!hasEligiblePlacement}
                        onChange={(event) => toggleProposal(name, event.currentTarget.checked)}
                      />
                      <span>{name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div
              className="library-workflow-top-tags__section"
              role="group"
              aria-label="Добавлены вручную"
            >
              <strong>Добавлены вручную</strong>
              {manualTagNames.length > 0 && (
                <div className="library-workflow-top-tags__manual">
                  {manualTagNames.map((name) => (
                    <Chip
                      key={name.toLocaleLowerCase()}
                      label={name}
                      className="library-tag-chip"
                      onRemove={() => toggleManualTag(name)}
                      removeLabel={`Удалить общий тег «${name}»`}
                    />
                  ))}
                </div>
              )}
              <LibraryTagPicker
                label="Добавить тег…"
                ariaLabel="Добавить тег…"
                tags={Object.keys(tagTypesByName)}
                allTags={Object.keys(tagTypesByName)}
                selectedTags={manualTagNames}
                tagTypesByName={{ ...rowTagTypes }}
                onToggle={toggleManualTag}
                emptyLabel="Нет"
              />
            </div>
          </section>
          <div className="library-scan-review__changes" ref={containerRef}>
            {scanSections.map((section) => {
              const rows = plan.tracks
                .map((change, trackIndex) => ({ change, trackIndex }))
                .filter(({ change, trackIndex }) =>
                  section.includes(change, effectivePlan?.tracks[trackIndex] ?? change),
                );
              if (rows.length === 0) return null;
              return (
                <section
                  className={`library-scan-review__section${rows.some(({ change }) => change.existingTrackId && (existingTagsByTrackId[change.existingTrackId]?.length ?? 0) > 0) ? ' library-scan-review__section--has-existing' : ''}`}
                  aria-label={section.label}
                  key={section.id}
                >
                  <Disclosure
                    title={`${section.label} · ${rows.length}`}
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
                  >
                    {(!collapsedSections.includes(section.id) ||
                      focusSectionId === section.id ||
                      rows.length <= 30) && (
                      <VirtualScanRows pinnedKey={openDetailsRowId ?? focusAfterMove?.rowId}>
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
                            (change.kind === 'changed-path' && change.resolution === 'same-track');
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
                                    ? 'Решение'
                                    : change.kind === 'attach-path'
                                      ? 'Новый путь'
                                      : pathCountLabel(change.fileRefs.length)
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
                                              checked={
                                                (change.resolution ?? 'new-track') === 'new-track'
                                              }
                                              onChange={() =>
                                                setResolution(trackIndex, 'new-track')
                                              }
                                            />
                                            Новый трек
                                          </label>
                                          <label>
                                            <input
                                              type="radio"
                                              name={radioName}
                                              checked={change.resolution === 'same-track'}
                                              onChange={() =>
                                                setResolution(trackIndex, 'same-track')
                                              }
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
                      </VirtualScanRows>
                    )}
                  </Disclosure>
                </section>
              );
            })}
          </div>
        </>
      )}
    </LibraryWorkflowDialog>
  );
};
