import { Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { Chip } from '@shared/components';
import { usePlaybackPreview } from '@shared/hooks';
import { ipcService } from '@shared/services/ipcService';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { TagType } from '../../../Domains/Library';
import type { FolderImportPlan } from '../../../Domains/Library/folderImportPlan';
import { useSettingsStore } from '../../shared/stores/settingsStore';

import { LibraryBpmAnalysisControls } from './LibraryBpmAnalysisControls';
import type { LibraryTagType } from './libraryData';
import { LibraryWorkflowDialog } from './LibraryWorkflowDialog';
import { getLibraryWorkflowProgressPresentation } from './libraryWorkflowProgress';
import { LibraryWorkflowResults, LibraryWorkflowResultsSection } from './LibraryWorkflowResults';
import { LibraryWorkflowTagGroups } from './LibraryWorkflowTagGroups';
import { LibraryWorkflowTrackRow } from './LibraryWorkflowTrackRow';
import { useLibraryWorkflowRowDensity } from './useLibraryWorkflowRowDensity';

interface PreviewResult {
  plan: FolderImportPlan;
  fileCount: number;
  scanErrors: Array<{ path: string; error: string }>;
  matchesByContentHash?: Record<string, { kind: 'source' | 'content'; trackId: string }>;
}

interface ImportProgress {
  stage: 'files' | 'bpm';
  processed: number;
  total: number;
  currentPath: string;
}

interface ImportSource {
  kind: 'file' | 'folder';
  path: string;
}

const sourceKey = (source: ImportSource): string =>
  `${source.kind}:${source.path.replace(/[\\/]+/g, '/').toLocaleLowerCase()}`;

const mergeImportSources = (
  current: readonly ImportSource[],
  additions: readonly ImportSource[],
): ImportSource[] => {
  const merged = [...current];
  const keys = new Set(current.map(sourceKey));
  for (const source of additions) {
    const key = sourceKey(source);
    if (keys.has(key)) continue;
    keys.add(key);
    merged.push(source);
  }
  return merged;
};

interface ApplyResult {
  imported: string[];
  alreadyImported: string[];
  failed: Array<{ path: string; error: string }>;
  summary?: {
    newRecords: number;
    updatedRecords: number;
    unchangedRecords: number;
    failedSourcePaths: number;
  };
}

interface Props {
  disabled: boolean;
  onComplete: () => Promise<void>;
  existingTagTypes: Record<string, LibraryTagType>;
  existingTracks?: Array<{
    id?: string;
    sourceRef?: string;
    sourceRefs?: readonly string[];
    tags: readonly string[];
    bpm?: number;
    tpm?: number;
    timeSignature?: string;
  }>;
  onCloseWorkflow?: () => void;
  onModeLockChange?: (locked: boolean) => void;
  onRescanLibrary?: () => void;
  onChooseLibrary?: () => void;
  workspaceId?: WorkspaceId;
}

const filterPlan = (plan: FolderImportPlan, removedNames: Set<string>): FolderImportPlan => {
  const selectedTags = plan.tags.filter((tag) => !removedNames.has(tag.name.toLocaleLowerCase()));
  const selectedNames = new Set(selectedTags.map((tag) => tag.name.toLocaleLowerCase()));
  return {
    tags: selectedTags,
    tracks: plan.tracks.map((track) => ({
      ...track,
      tagNames: track.tagNames.filter((name) => selectedNames.has(name.toLocaleLowerCase())),
    })),
  };
};

const sourceLocation = (path: string): string => path || 'Корень папки';
const tagNameKey = (name: string) => name.toLocaleLowerCase();
const uniqueTagNames = (names: readonly string[]) => {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = tagNameKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const planWithSharedTags = (
  source: FolderImportPlan,
  sharedNames: string[],
  sharedTypes: Record<string, LibraryTagType>,
  existingTypes: Record<string, LibraryTagType>,
  removedNames: string[],
  rowOverrides: ReadonlyMap<string, ReadonlyMap<string, { name: string; selected: boolean }>>,
): FolderImportPlan => {
  const existingByName = new Map(
    Object.entries(existingTypes).map(([name, type]) => [tagNameKey(name), type]),
  );
  const sourceByName = new Map(source.tags.map((tag) => [tagNameKey(tag.name), tag]));
  const tagType = (name: string) => {
    const key = tagNameKey(name);
    const type = existingByName.get(key) ?? sharedTypes[key];
    if (type) return type === 'dance' ? TagType.Dance : TagType.Ordinary;
    return sourceByName.get(key)?.type ?? TagType.Ordinary;
  };
  const tags = uniqueTagNames([...source.tags.map((tag) => tag.name), ...sharedNames]).map(
    (name) => ({ name, type: tagType(name) }),
  );
  const plan = {
    tags,
    tracks: source.tracks.map((track) => ({
      ...track,
      tagNames: uniqueTagNames([...track.tagNames, ...sharedNames]),
    })),
  };
  const sharedNameSet = new Set(sharedNames.map((name) => name.toLocaleLowerCase()));
  const effectiveRemovedNames = removedNames.filter(
    (name) => !sharedNameSet.has(name.toLocaleLowerCase()),
  );
  const filtered = filterPlan(
    plan,
    new Set(effectiveRemovedNames.map((name) => name.toLocaleLowerCase())),
  );
  return {
    tags: filtered.tags,
    tracks: filtered.tracks.map((track) => {
      const selected = new Map(track.tagNames.map((name) => [name.toLocaleLowerCase(), name]));
      for (const [key, override] of rowOverrides.get(track.contentHash) ?? []) {
        if (override.selected) {
          selected.set(key, override.name);
          if (!filtered.tags.some((tag) => tag.name.toLocaleLowerCase() === key)) {
            filtered.tags.push({ name: override.name, type: tagType(override.name) });
          }
        } else {
          selected.delete(key);
        }
      }
      return { ...track, tagNames: [...selected.values()] };
    }),
  };
};

const isAbortError = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'AbortError' || /cancel|abort|отмен/i.test(error.message));

export const LibraryFolderImport: React.FC<Props> = ({
  disabled,
  onComplete,
  existingTagTypes,
  existingTracks = [],
  onCloseWorkflow,
  onModeLockChange,
  onRescanLibrary,
  onChooseLibrary,
  workspaceId = 'library-workflow',
}) => {
  const [sources, setSources] = useState<ImportSource[]>([]);
  const [choosingSources, setChoosingSources] = useState(false);
  const [manualTagNames, setManualTagNames] = useState<string[]>([]);
  const [disabledManualTagNames, setDisabledManualTagNames] = useState<string[]>([]);
  const sharedTags = manualTagNames.filter(
    (name) => !disabledManualTagNames.includes(tagNameKey(name)),
  );
  const [sharedTagTypes, setSharedTagTypes] = useState<Record<string, LibraryTagType>>({});
  const [removedTagNames, setRemovedTagNames] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [sourcePlan, setSourcePlan] = useState<FolderImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [bpmAnalysisBusy, setBpmAnalysisBusy] = useState(false);
  const autoAnalyzeBpm = useSettingsStore((state) => state.libraryAutoAnalyzeBpm);
  const [busyPhase, setBusyPhase] = useState<'scan' | 'import' | null>(null);
  const [dialogOpen, setDialogOpen] = useState(true);
  const [progress, setProgress] = useState<ImportProgress>({
    stage: 'files',
    processed: 0,
    total: 0,
    currentPath: '',
  });
  const [message, setMessage] = useState('');
  const [failures, setFailures] = useState<Array<{ path: string; error: string }>>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [openDetailsContentHash, setOpenDetailsContentHash] = useState<string | null>(null);
  const [focusAfterMove, setFocusAfterMove] = useState<string | null>(null);
  const { density, containerRef } = useLibraryWorkflowRowDensity();
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });
  const removedTempoHashes = useRef(new Set<string>());
  const rowTagOverrides = useRef(
    new Map<string, Map<string, { name: string; selected: boolean }>>(),
  );
  const activeJobId = useRef<string | null>(null);
  const activeTask = useRef<Promise<unknown> | null>(null);
  useLayoutEffect(() => {
    if (!focusAfterMove) return;
    const target = document.getElementById(`library-import-details-${focusAfterMove}`);
    if (target) {
      target.focus();
      setFocusAfterMove(null);
    }
  }, [focusAfterMove, preview]);
  useEffect(() => {
    onModeLockChange?.(busy || bpmAnalysisBusy || Boolean(preview));
  }, [bpmAnalysisBusy, busy, onModeLockChange, preview]);
  const resetTagDraft = () => {
    setRemovedTagNames([]);
    setManualTagNames([]);
    setDisabledManualTagNames([]);
    setSharedTagTypes({});
  };
  const closeWorkflow = () => {
    resetTagDraft();
    removedTempoHashes.current.clear();
    rowTagOverrides.current.clear();
    setFocusAfterMove(null);
    onModeLockChange?.(false);
    onCloseWorkflow?.();
  };
  const folderTagNames = sourcePlan?.tags.map((tag) => tag.name) ?? [];
  const folderKeys = new Set(folderTagNames.map(tagNameKey));
  const manualKeys = new Set(manualTagNames.map(tagNameKey));
  const existingByName = new Map(
    Object.entries(existingTagTypes).map(([name, type]) => [tagNameKey(name), type]),
  );
  const folderTypes = new Map(
    (sourcePlan?.tags ?? []).map((tag) => [tagNameKey(tag.name), tag.type]),
  );
  const displayedTags = uniqueTagNames([...folderTagNames, ...manualTagNames]);
  const knownTagNames = [...Object.keys(existingTagTypes), ...folderTagNames, ...manualTagNames];
  const availableTagNames = uniqueTagNames(knownTagNames);
  const pickerTagTypes = Object.fromEntries(
    knownTagNames.map((name): [string, LibraryTagType] => {
      const key = tagNameKey(name);
      return [
        name,
        existingByName.get(key) ??
          sharedTagTypes[key] ??
          (folderTypes.get(key) === TagType.Dance ? 'dance' : 'general'),
      ];
    }),
  );
  const removedFolderKeys = new Set(removedTagNames.map(tagNameKey));
  const sharedKeys = new Set(sharedTags.map(tagNameKey));
  useEffect(
    () =>
      ipcService.on('library:folderImportProgress', (value) => {
        if (value && typeof value === 'object') {
          const update = value as {
            jobId?: unknown;
            processed?: unknown;
            total?: unknown;
            currentPath?: unknown;
            stage?: unknown;
          };
          if (
            typeof update.processed === 'number' &&
            typeof update.total === 'number' &&
            update.jobId === activeJobId.current
          ) {
            setProgress({
              stage: update.stage === 'bpm' ? 'bpm' : 'files',
              processed: update.processed,
              total: update.total,
              currentPath: typeof update.currentPath === 'string' ? update.currentPath : '',
            });
          }
        }
      }),
    [],
  );
  const prepare = async (
    nextSources: ImportSource[],
    tags = sharedTags,
    tagTypes = sharedTagTypes,
    removedNames = removedTagNames,
  ) => {
    if (nextSources.length === 0) {
      setSources([]);
      setSourcePlan(null);
      setPreview(null);
      return;
    }
    setBusy(true);
    setBusyPhase('scan');
    setMessage('Сканирование источников…');
    setProgress({ stage: 'files', processed: 0, total: 0, currentPath: '' });
    const jobId = crypto.randomUUID();
    activeJobId.current = jobId;
    try {
      const task = ipcService.invoke<PreviewResult>(
        'library:previewImport',
        { sources: nextSources, sharedTagNames: [], jobId, analyzeBpm: autoAnalyzeBpm },
        false,
      );
      activeTask.current = task;
      const result = await task;
      const nextPlan = {
        ...result.plan,
        tracks: result.plan.tracks.map((track) =>
          removedTempoHashes.current.has(track.contentHash)
            ? { ...track, tempoCandidates: undefined }
            : track,
        ),
      };
      setSources(nextSources);
      setSourcePlan(nextPlan);
      setPreview({
        ...result,
        plan: planWithSharedTags(
          nextPlan,
          tags,
          tagTypes,
          existingTagTypes,
          removedNames,
          rowTagOverrides.current,
        ),
      });
      setMessage('');
    } catch (error) {
      setMessage(
        isAbortError(error)
          ? 'Сканирование источников отменено'
          : error instanceof Error
            ? error.message
            : String(error),
      );
    } finally {
      if (activeJobId.current === jobId) activeJobId.current = null;
      activeTask.current = null;
      setBusy(false);
      setBusyPhase(null);
    }
  };
  const chooseSources = async (kind: ImportSource['kind']) => {
    if (busy || bpmAnalysisBusy || choosingSources) return;
    setChoosingSources(true);
    try {
      const selected =
        kind === 'file'
          ? await ipcService.showOpenFilesDialog({
              title: 'Добавить аудиофайлы для импорта',
              filters: [{ name: 'Аудиофайлы', extensions: ['mp3', 'wav', 'flac', 'm4a', 'ogg'] }],
            })
          : await ipcService.showOpenFoldersDialog({ title: 'Добавить папки для импорта' });
      if (!selected || selected.length === 0) return;
      const nextSources = mergeImportSources(
        sources,
        selected.map((path) => ({ kind, path })),
      );
      if (nextSources.length === sources.length) return;
      await prepare(nextSources);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setChoosingSources(false);
    }
  };
  const removeSource = (source: ImportSource) => {
    const sourceId = sourceKey(source);
    const nextSources = sources.filter((item) => sourceKey(item) !== sourceId);
    void prepare(nextSources);
  };
  const updateTagPlan = (
    selectedShared = sharedTags,
    types = sharedTagTypes,
    removedFolders = removedTagNames,
  ) => {
    if (!sourcePlan) return;
    setPreview(
      (current) =>
        current && {
          ...current,
          plan: planWithSharedTags(
            sourcePlan,
            selectedShared,
            types,
            existingTagTypes,
            removedFolders,
            rowTagOverrides.current,
          ),
        },
    );
  };
  const toggleTopTag = (name: string, included: boolean) => {
    const key = tagNameKey(name);
    const disabledManual = manualKeys.has(key)
      ? included
        ? disabledManualTagNames.filter((entry) => entry !== key)
        : [...disabledManualTagNames, key]
      : disabledManualTagNames;
    const removedFolders = folderKeys.has(key)
      ? included
        ? removedTagNames.filter((entry) => tagNameKey(entry) !== key)
        : [...removedTagNames, name]
      : removedTagNames;
    setDisabledManualTagNames(disabledManual);
    setRemovedTagNames(removedFolders);
    updateTagPlan(
      manualTagNames.filter((tag) => !disabledManual.includes(tagNameKey(tag))),
      sharedTagTypes,
      removedFolders,
    );
  };
  const addSharedTag = (name: string, type?: LibraryTagType) => {
    const types = type ? { ...sharedTagTypes, [tagNameKey(name)]: type } : sharedTagTypes;
    setManualTagNames([...manualTagNames, name]);
    setSharedTagTypes(types);
    updateTagPlan([...sharedTags, name], types);
  };
  const moveToDances = (name: string) => {
    const types: Record<string, LibraryTagType> = {
      ...sharedTagTypes,
      [tagNameKey(name)]: 'dance',
    };
    setSharedTagTypes(types);
    updateTagPlan(sharedTags, types);
  };
  const toggleRowTag = (
    contentHash: string,
    name: string,
    selected: boolean,
    movesSection: boolean,
  ) => {
    const overrides =
      rowTagOverrides.current.get(contentHash) ??
      new Map<string, { name: string; selected: boolean }>();
    overrides.set(name.toLocaleLowerCase(), { name, selected });
    rowTagOverrides.current.set(contentHash, overrides);
    if (movesSection) {
      setOpenDetailsContentHash(null);
      setFocusAfterMove(contentHash);
    }
    if (sourcePlan) {
      setPreview((current) =>
        current
          ? {
              ...current,
              plan: planWithSharedTags(
                sourcePlan,
                sharedTags,
                sharedTagTypes,
                existingTagTypes,
                removedTagNames,
                rowTagOverrides.current,
              ),
            }
          : current,
      );
    }
  };
  const cancelActiveJob = async () => {
    const jobId = activeJobId.current;
    if (!jobId) return;
    try {
      await ipcService.invoke('library:cancelFolderImport', { jobId });
      await activeTask.current?.catch(() => undefined);
    } catch (error) {
      setMessage(
        `Не удалось отменить операцию: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  const closeDialog = () => {
    if (bpmAnalysisBusy) return;
    if (busy) {
      void cancelActiveJob();
      return;
    }
    setPreview(null);
    setSourcePlan(null);
    setSources([]);
    setMessage('');
    setFailures([]);
    setDialogOpen(false);
    closeWorkflow();
  };
  const apply = async () => {
    if (!preview) return;
    setBusy(true);
    setBusyPhase('import');
    const jobId = crypto.randomUUID();
    activeJobId.current = jobId;
    try {
      const plan = {
        ...preview.plan,
        tracks: preview.plan.tracks.map((track) => {
          const existing = existingTracks.find((candidate) =>
            track.sourcePaths.some(
              (sourcePath) =>
                candidate.sourceRef === sourcePath || candidate.sourceRefs?.includes(sourcePath),
            ),
          );
          return existing ? { ...track, tagNames: [] } : track;
        }),
      };
      const task = ipcService.invoke<ApplyResult & { snapshot: unknown }>(
        'library:importFolder',
        {
          plan,
          jobId,
        },
        false,
      );
      activeTask.current = task;
      const result = await task;
      await onComplete();
      const failureMessagesByPath = new Map<string, Set<string>>();
      for (const { path, error } of [...preview.scanErrors, ...result.failed]) {
        const messages = failureMessagesByPath.get(path) ?? new Set<string>();
        messages.add(error);
        failureMessagesByPath.set(path, messages);
      }
      const operationFailures = Array.from(failureMessagesByPath, ([path, messages]) => ({
        path,
        error: [...messages].join(' · '),
      }));
      const failedSourcePathCount = operationFailures.length;
      setMessage(
        result.summary
          ? [
              `Добавлено записей: ${result.summary.newRecords}.`,
              `Обновлено записей: ${result.summary.updatedRecords}.`,
              `Без изменений: ${result.summary.unchangedRecords}.`,
              `Путей с ошибками: ${failedSourcePathCount}.`,
            ].join(' ')
          : `Импорт завершён. Точная сводка результатов недоступна. Путей с ошибками: ${failedSourcePathCount}.`,
      );
      setFailures(operationFailures);
      resetTagDraft();
      removedTempoHashes.current.clear();
      rowTagOverrides.current.clear();
      setPreview(null);
      setSourcePlan(null);
      setSources([]);
      setDialogOpen(false);
    } catch (error) {
      if (isAbortError(error)) {
        setMessage('Импорт отменён');
        setPreview(null);
        setSourcePlan(null);
        setSources([]);
        setDialogOpen(false);
        closeWorkflow();
      } else {
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      activeJobId.current = null;
      activeTask.current = null;
      setBusy(false);
      setBusyPhase(null);
    }
  };
  const progressStage = busyPhase === 'import' ? 'apply' : progress.stage;
  const progressPresentation = getLibraryWorkflowProgressPresentation(
    progressStage ?? 'files',
    progress.processed,
    progress.total,
  );
  const workflowProgress = busy
    ? {
        ...progressPresentation,
        processed: busyPhase === 'scan' ? progress.processed : 0,
        total: busyPhase === 'scan' ? progress.total : 0,
        currentPath: busyPhase === 'scan' ? progress.currentPath : undefined,
        action: (
          <Button variant="secondary" size="sm" onClick={() => void cancelActiveJob()}>
            Остановить импорт
          </Button>
        ),
      }
    : undefined;
  const workflowFooter = !dialogOpen ? undefined : preview ? (
    <>
      <Button
        variant="secondary"
        size="sm"
        disabled={busy || bpmAnalysisBusy}
        onClick={closeDialog}
      >
        Отмена
      </Button>
      <Button
        variant="primary"
        size="sm"
        disabled={busy || preview.fileCount === 0}
        onClick={() => void apply()}
      >
        {busy ? 'Импорт…' : 'Импортировать'}
      </Button>
    </>
  ) : !busy ? (
    <Button variant="secondary" size="sm" disabled={bpmAnalysisBusy} onClick={closeDialog}>
      Отмена
    </Button>
  ) : undefined;
  const workflowErrors = preview
    ? {
        label: 'Ошибки сканирования',
        items: preview.scanErrors.map(({ path, error }) => ({ path, message: error })),
      }
    : undefined;
  const playCandidate = (track: { id: string; title: string; audioFilePath?: string }) => {
    if (!track.audioFilePath) return;
    void startPlayback({
      id: `library-workflow-${track.audioFilePath}`,
      path: track.audioFilePath,
      name: track.title,
    });
  };
  const importRows = (preview?.plan.tracks ?? []).map((track) => {
    const sourceMatch = existingTracks.find((candidate) =>
      track.sourcePaths.some(
        (sourcePath) =>
          candidate.sourceRef === sourcePath || candidate.sourceRefs?.includes(sourcePath),
      ),
    );
    const match = preview?.matchesByContentHash?.[track.contentHash];
    const existing =
      sourceMatch ??
      (match?.kind === 'content'
        ? existingTracks.find((candidate) => candidate.id === match.trackId)
        : undefined);
    const matchKind = sourceMatch ? 'source' : match?.kind;
    const savedTags = new Set((existing?.tags ?? []).map((name) => name.toLocaleLowerCase()));
    const addedTags =
      matchKind === 'source'
        ? []
        : track.tagNames.filter((name) => !savedTags.has(name.toLocaleLowerCase()));
    const section =
      matchKind === 'source' || (matchKind === 'content' && addedTags.length === 0)
        ? 'existing'
        : matchKind === 'content'
          ? 'updated'
          : 'new';
    return { track, existing, matchKind, addedTags, section };
  });
  const importSections = [
    { id: 'new', label: 'Новые треки' },
    { id: 'updated', label: 'Новые теги для существующих треков' },
    { id: 'existing', label: 'Уже в библиотеке' },
  ] as const;

  return (
    <section className="library-folder-import" aria-label="Импорт файлов и папок библиотеки">
      <LibraryWorkflowDialog
        open={dialogOpen}
        title="Импорт библиотеки"
        dialogClassName="library-folder-import__dialog"
        bodyClassName="library-folder-import__content"
        progress={workflowProgress}
        error={dialogOpen && message !== 'Сканирование источников…' ? message : null}
        errors={workflowErrors}
        footer={workflowFooter}
      >
        {!preview && (
          <LibraryBpmAnalysisControls
            workspaceId={workspaceId}
            disabled={disabled || busy}
            onBusyChange={setBpmAnalysisBusy}
          />
        )}
        <div className="library-folder-import__source-actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={(!preview && disabled) || busy || bpmAnalysisBusy || choosingSources}
            onClick={() => void chooseSources('file')}
          >
            Добавить файлы…
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={(!preview && disabled) || busy || bpmAnalysisBusy || choosingSources}
            onClick={() => void chooseSources('folder')}
          >
            Добавить папки…
          </Button>
          {!preview && onRescanLibrary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || busy || bpmAnalysisBusy}
              onClick={onRescanLibrary}
            >
              Пересканировать библиотеку
            </Button>
          )}
          {!preview && onChooseLibrary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || busy || bpmAnalysisBusy}
              onClick={onChooseLibrary}
            >
              Открыть библиотеку…
            </Button>
          )}
        </div>
        {sources.length > 0 && (
          <section className="library-folder-import__sources" aria-label="Источники">
            <h3>Источники</h3>
            <div className="library-folder-import__source-list">
              {sources.map((source) => (
                <Chip
                  key={sourceKey(source)}
                  label={source.path}
                  className="library-tag-chip"
                  onRemove={busy ? undefined : () => removeSource(source)}
                  removeLabel={`Удалить ${source.kind === 'file' ? 'файл' : 'папку'} «${source.path}»`}
                />
              ))}
            </div>
          </section>
        )}
        {preview && (
          <>
            <LibraryWorkflowTagGroups
              showTitle
              tags={displayedTags}
              availableTagNames={availableTagNames}
              tagTypesByName={pickerTagTypes}
              getToggleState={(name) => {
                const key = tagNameKey(name);
                return {
                  checked:
                    sharedKeys.has(key) || (folderKeys.has(key) && !removedFolderKeys.has(key)),
                };
              }}
              onToggle={toggleTopTag}
              onAdd={addSharedTag}
              onCreate={addSharedTag}
              canChangeType={(name) => !existingByName.has(tagNameKey(name))}
              onMoveToDances={moveToDances}
              bulkAction={
                folderTagNames.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={folderTagNames.every((name) =>
                      removedFolderKeys.has(tagNameKey(name)),
                    )}
                    onClick={() => {
                      setRemovedTagNames(folderTagNames);
                      updateTagPlan(sharedTags, sharedTagTypes, folderTagNames);
                    }}
                  >
                    Отключить все теги из папок
                  </Button>
                )
              }
            />
            <LibraryWorkflowResults containerRef={containerRef} ariaLabel="Найденные записи">
              {importSections.map((section) => {
                const rows = importRows.filter((row) => row.section === section.id);
                if (rows.length === 0) return null;
                return (
                  <LibraryWorkflowResultsSection
                    key={section.id}
                    label={section.label}
                    hasExistingTags={rows.some(({ existing }) => (existing?.tags.length ?? 0) > 0)}
                    pinnedKey={openDetailsContentHash ?? focusAfterMove}
                    forceExpanded={rows.some(({ track }) => track.contentHash === focusAfterMove)}
                  >
                    {rows.map(({ track, existing, matchKind, addedTags }) => {
                      const fileRef = track.sourcePaths[0] ?? '';
                      const trackId = `library-workflow-${fileRef}`;
                      return (
                        <div className="library-workflow-track-entry" key={track.contentHash}>
                          <LibraryWorkflowTrackRow
                            fileRef={fileRef}
                            playablePath={fileRef || undefined}
                            tagNames={addedTags}
                            bpm={existing?.bpm}
                            tpm={existing?.tpm}
                            timeSignature={existing?.timeSignature}
                            proposedTempo={track.tempoCandidates?.[0]}
                            onRemoveTempo={() => {
                              removedTempoHashes.current.add(track.contentHash);
                              setPreview((current) =>
                                current
                                  ? {
                                      ...current,
                                      plan: {
                                        ...current.plan,
                                        tracks: current.plan.tracks.map((item) =>
                                          item.contentHash === track.contentHash
                                            ? { ...item, tempoCandidates: undefined }
                                            : item,
                                        ),
                                      },
                                    }
                                  : current,
                              );
                              setSourcePlan((current) =>
                                current
                                  ? {
                                      ...current,
                                      tracks: current.tracks.map((item) =>
                                        item.contentHash === track.contentHash
                                          ? { ...item, tempoCandidates: undefined }
                                          : item,
                                      ),
                                    }
                                  : current,
                              );
                            }}
                            existingTagNames={existing?.tags}
                            tagTypesByName={pickerTagTypes}
                            availableTagNames={
                              matchKind === 'source'
                                ? undefined
                                : availableTagNames.filter(
                                    (name) =>
                                      !existing?.tags.some(
                                        (tag) =>
                                          tag.toLocaleLowerCase() === name.toLocaleLowerCase(),
                                      ),
                                  )
                            }
                            onToggleTag={
                              matchKind === 'source'
                                ? undefined
                                : (name) =>
                                    toggleRowTag(
                                      track.contentHash,
                                      name,
                                      !addedTags.some(
                                        (tag) =>
                                          tag.toLocaleLowerCase() === name.toLocaleLowerCase(),
                                      ),
                                      matchKind === 'content' &&
                                        (addedTags.length === 0 ||
                                          (addedTags.length === 1 &&
                                            addedTags.some(
                                              (tag) =>
                                                tag.toLocaleLowerCase() ===
                                                name.toLocaleLowerCase(),
                                            ))),
                                    )
                            }
                            isSelected={selectedCandidateId === track.contentHash}
                            onSelect={() => setSelectedCandidateId(track.contentHash)}
                            isActive={activeTrackId === trackId}
                            isPlaying={activeTrackId === trackId && playerStatus === 'playing'}
                            onPlay={playCandidate}
                            onPause={pausePlayback}
                            detailsOpen={openDetailsContentHash === track.contentHash}
                            onDetailsOpenChange={(isOpen) =>
                              setOpenDetailsContentHash(isOpen ? track.contentHash : null)
                            }
                            detailsButtonId={`library-import-details-${track.contentHash}`}
                            info={
                              matchKind === 'source'
                                ? 'Уже импортирован'
                                : matchKind === 'content'
                                  ? 'Новые теги'
                                  : `${track.sourcePaths.length} ${track.sourcePaths.length === 1 ? 'файл' : 'файла'}`
                            }
                            density={density}
                            details={
                              <>
                                {matchKind === 'source' && <p>Уже импортирован</p>}
                                {matchKind === 'content' && <p>Копия существующего трека</p>}
                                <ul className="library-workflow-track-entry__paths">
                                  {track.sourcePaths.map((path) => (
                                    <li key={path}>
                                      <code>{path}</code>
                                    </li>
                                  ))}
                                </ul>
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
            <div className="library-folder-import__summary">
              <p>
                Найдено аудиофайлов: {preview.fileCount}. Одинаковые копии станут одной записью.
              </p>
              <span>Аудиофайлов найдено</span>
              <strong>{preview.fileCount}</strong>
              <span>Записей после объединения копий</span>
              <strong>{preview.plan.tracks.length}</strong>
              <div className="library-folder-import__rescan">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || bpmAnalysisBusy}
                  onClick={() => void prepare(sources)}
                >
                  Пересканировать
                </Button>
              </div>
            </div>
          </>
        )}
      </LibraryWorkflowDialog>
      {message && !dialogOpen && (
        <div className="library-folder-import__result" role="status">
          <p>{message}</p>
          <Button variant="primary" size="sm" onClick={closeDialog}>
            Готово
          </Button>
        </div>
      )}
      {failures.length > 0 && (
        <ul role="status" className="library-folder-import__failures">
          {failures.map((failure) => (
            <li key={failure.path}>
              {sourceLocation(failure.path)}: {failure.error}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
