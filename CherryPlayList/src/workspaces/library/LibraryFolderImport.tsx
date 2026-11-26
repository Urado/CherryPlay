import { Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { Chip } from '@shared/components';
import { usePlaybackPreview } from '@shared/hooks';
import { ipcService } from '@shared/services/ipcService';
import React, { useEffect, useRef, useState } from 'react';

import { TagType } from '../../../Domains/Library';
import type { FolderImportPlan } from '../../../Domains/Library/folderImportPlan';

import type { LibraryTagType } from './libraryData';
import { LibraryTagPicker } from './LibraryTagPicker';
import { LibraryWorkflowDialog } from './LibraryWorkflowDialog';
import { LibraryWorkflowTrackRow } from './LibraryWorkflowTrackRow';
import { useLibraryWorkflowRowDensity } from './useLibraryWorkflowRowDensity';

interface PreviewResult {
  plan: FolderImportPlan;
  fileCount: number;
  scanErrors: Array<{ path: string; error: string }>;
  matchesByContentHash?: Record<string, { kind: 'source' | 'content'; trackId: string }>;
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
  }>;
  open?: boolean;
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

const planWithSharedTags = (
  source: FolderImportPlan,
  sharedNames: string[],
  sharedTypes: Record<string, LibraryTagType>,
  existingTypes: Record<string, LibraryTagType>,
  removedNames: string[],
): FolderImportPlan => {
  const tags = [...source.tags];
  const knownNames = new Set(tags.map((tag) => tag.name.toLocaleLowerCase()));
  for (const name of sharedNames) {
    const normalized = name.toLocaleLowerCase();
    const existingName = tags.find((tag) => tag.name.toLocaleLowerCase() === normalized)?.name;
    if (!knownNames.has(normalized)) {
      const type =
        Object.entries(existingTypes).find(
          ([existingName]) => existingName.toLocaleLowerCase() === normalized,
        )?.[1] ??
        sharedTypes[normalized] ??
        'general';
      tags.push({ name, type: type === 'dance' ? 'Танец' : 'Обычный' });
      knownNames.add(normalized);
    }
    if (existingName && sharedTypes[normalized] && !existingTypes[existingName]) {
      const tag = tags.find((item) => item.name === existingName);
      if (tag) tag.type = sharedTypes[normalized] === 'dance' ? 'Танец' : 'Обычный';
    }
  }
  const plan = {
    tags,
    tracks: source.tracks.map((track) => ({
      ...track,
      tagNames: Array.from(new Set([...track.tagNames, ...sharedNames])),
    })),
  };
  const sharedNameSet = new Set(sharedNames.map((name) => name.toLocaleLowerCase()));
  const effectiveRemovedNames = removedNames.filter(
    (name) => !sharedNameSet.has(name.toLocaleLowerCase()),
  );
  return filterPlan(plan, new Set(effectiveRemovedNames.map((name) => name.toLocaleLowerCase())));
};

const isAbortError = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'AbortError' || /cancel|abort|отмен/i.test(error.message));

export const LibraryFolderImport: React.FC<Props> = ({
  disabled,
  onComplete,
  existingTagTypes,
  existingTracks = [],
  open = false,
  onCloseWorkflow,
  onModeLockChange,
  onRescanLibrary,
  onChooseLibrary,
  workspaceId = 'library-workflow',
}) => {
  const [sources, setSources] = useState<ImportSource[]>([]);
  const [choosingSources, setChoosingSources] = useState(false);
  const [sharedTags, setSharedTags] = useState<string[]>([]);
  const [sharedTagTypes, setSharedTagTypes] = useState<Record<string, LibraryTagType>>({});
  const [removedTagNames, setRemovedTagNames] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [sourcePlan, setSourcePlan] = useState<FolderImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyPhase, setBusyPhase] = useState<'scan' | 'import' | null>(null);
  const [dialogOpen, setDialogOpen] = useState(open);
  const [workflowContentElement, setWorkflowContentElement] = useState<HTMLElement | null>(null);
  const [progress, setProgress] = useState({ processed: 0, total: 0, currentPath: '' });
  const [message, setMessage] = useState('');
  const [failures, setFailures] = useState<Array<{ path: string; error: string }>>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [openDetailsContentHash, setOpenDetailsContentHash] = useState<string | null>(null);
  const { density, containerRef } = useLibraryWorkflowRowDensity();
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });
  const activeJobId = useRef<string | null>(null);
  const activeTask = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    setDialogOpen(open);
  }, [open]);
  useEffect(() => {
    onModeLockChange?.(busy || Boolean(preview));
  }, [busy, onModeLockChange, preview]);
  const closeWorkflow = () => {
    onModeLockChange?.(false);
    onCloseWorkflow?.();
  };
  const folderTagNames = sourcePlan?.tags.map((tag) => tag.name) ?? [];
  const folderTagTypes = Object.fromEntries(
    (sourcePlan?.tags ?? []).map((tag) => [
      tag.name,
      tag.type === TagType.Dance ? 'dance' : 'general',
    ]),
  );
  const planTagTypes = Object.fromEntries(
    (preview?.plan.tags ?? []).map((tag) => [
      tag.name,
      tag.type === TagType.Dance ? 'dance' : 'general',
    ]),
  );
  const availableTagNames = Array.from(
    new Set([...Object.keys(existingTagTypes), ...folderTagNames, ...sharedTags]),
  );
  const pickerTagTypes = { ...folderTagTypes, ...planTagTypes, ...existingTagTypes };
  const includedFolderTags = folderTagNames.filter(
    (name) =>
      !removedTagNames.some((removed) => removed.toLocaleLowerCase() === name.toLocaleLowerCase()),
  );
  useEffect(
    () =>
      ipcService.on('library:folderImportProgress', (value) => {
        if (value && typeof value === 'object') {
          const update = value as {
            jobId?: unknown;
            processed?: unknown;
            total?: unknown;
            currentPath?: unknown;
          };
          if (
            typeof update.processed === 'number' &&
            typeof update.total === 'number' &&
            update.jobId === activeJobId.current
          ) {
            setProgress({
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
    setProgress({ processed: 0, total: 0, currentPath: '' });
    const jobId = crypto.randomUUID();
    activeJobId.current = jobId;
    try {
      const task = ipcService.invoke<PreviewResult>(
        'library:previewImport',
        { sources: nextSources, sharedTagNames: [], jobId },
        false,
      );
      activeTask.current = task;
      const result = await task;
      setSources(nextSources);
      setSourcePlan(result.plan);
      setPreview({
        ...result,
        plan: planWithSharedTags(result.plan, tags, tagTypes, existingTagTypes, removedNames),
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
    if (busy || choosingSources) return;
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
  const toggleTagNames = (changedNames: readonly string[], selected: boolean) => {
    const normalizedNames = new Set(changedNames.map((name) => name.toLocaleLowerCase()));
    const names = selected
      ? removedTagNames.filter((item) => !normalizedNames.has(item.toLocaleLowerCase()))
      : Array.from(new Set([...removedTagNames, ...changedNames]));
    setRemovedTagNames(names);
    if (sourcePlan)
      setPreview(
        (current) =>
          current && {
            ...current,
            plan: planWithSharedTags(
              sourcePlan,
              sharedTags,
              sharedTagTypes,
              existingTagTypes,
              names,
            ),
          },
      );
  };
  const toggleTag = (name: string, selected: boolean) => toggleTagNames([name], selected);
  const toggleSharedTag = (tag: string) => {
    const normalized = tag.toLocaleLowerCase();
    const changedTags = sharedTags.some((item) => item.toLocaleLowerCase() === normalized)
      ? sharedTags.filter((item) => item.toLocaleLowerCase() !== normalized)
      : [...sharedTags, tag];
    setSharedTags(changedTags);
    if (sourcePlan)
      setPreview(
        (current) =>
          current && {
            ...current,
            plan: planWithSharedTags(
              sourcePlan,
              changedTags,
              sharedTagTypes,
              existingTagTypes,
              removedTagNames,
            ),
          },
      );
  };
  const createSharedTag = (tag: string, type: LibraryTagType) => {
    const normalized = tag.toLocaleLowerCase();
    const tags = sharedTags.some((item) => item.toLocaleLowerCase() === normalized)
      ? sharedTags
      : [...sharedTags, tag];
    const types = { ...sharedTagTypes, [normalized]: type };
    setSharedTags(tags);
    setSharedTagTypes(types);
    if (sourcePlan)
      setPreview(
        (current) =>
          current && {
            ...current,
            plan: planWithSharedTags(sourcePlan, tags, types, existingTagTypes, removedTagNames),
          },
      );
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
    if (busy) {
      void cancelActiveJob();
      return;
    }
    setPreview(null);
    setSourcePlan(null);
    setSources([]);
    setRemovedTagNames([]);
    setSharedTags([]);
    setSharedTagTypes({});
    setMessage('');
    setFailures([]);
    setDialogOpen(open);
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
      const task = ipcService.invoke<ApplyResult & { snapshot: unknown }>('library:importFolder', {
        plan,
        jobId,
      });
      activeTask.current = task;
      const result = await task;
      await onComplete();
      setMessage(
        `Добавлено: ${result.imported.length}. Уже в библиотеке: ${result.alreadyImported.length}. Ошибок: ${result.failed.length}.`,
      );
      setFailures(result.failed);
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
  const workflowProgress = busy
    ? {
        message:
          busyPhase === 'import'
            ? 'Добавление файлов…'
            : progress.total
              ? `Обработано ${progress.processed} из ${progress.total}`
              : 'Подсчёт файлов…',
        processed: busyPhase === 'scan' ? progress.processed : 0,
        total: busyPhase === 'scan' ? progress.total : 0,
        ariaLabel: busyPhase === 'import' ? 'Импорт файлов' : 'Прогресс сканирования',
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
      <Button variant="secondary" size="sm" disabled={busy} onClick={closeDialog}>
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
    <Button variant="secondary" size="sm" onClick={closeDialog}>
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
      {!open && (
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || busy}
          onClick={() => {
            setMessage('');
            setDialogOpen(true);
          }}
        >
          Импорт файлов и папок…
        </Button>
      )}
      <LibraryWorkflowDialog
        open={dialogOpen}
        title="Импорт библиотеки"
        dialogClassName="library-folder-import__dialog"
        bodyClassName="library-folder-import__content"
        progress={workflowProgress}
        error={dialogOpen && message !== 'Сканирование источников…' ? message : null}
        errors={workflowErrors}
        footer={workflowFooter}
        modal={!open}
        onEscape={closeDialog}
        onBackdropClose={closeDialog}
        onContentElement={setWorkflowContentElement}
      >
        {sources.length === 0 && (
          <p>Добавьте аудиофайлы или папки, чтобы собрать общий черновик импорта.</p>
        )}
        <div className="library-folder-import__source-actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={(!preview && disabled) || busy || choosingSources}
            onClick={() => void chooseSources('file')}
          >
            Добавить файлы…
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={(!preview && disabled) || busy || choosingSources}
            onClick={() => void chooseSources('folder')}
          >
            Добавить папки…
          </Button>
          {onRescanLibrary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || busy || Boolean(preview)}
              onClick={onRescanLibrary}
            >
              Пересканировать библиотеку
            </Button>
          )}
          {onChooseLibrary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || busy || Boolean(preview)}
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
            <section className="library-workflow-top-tags" aria-label="Теги">
              <h3>Теги</h3>
              <div
                className="library-workflow-top-tags__section"
                role="group"
                aria-label="Теги из папок"
              >
                <div className="library-workflow-top-tags__heading">
                  <strong>Теги из папок</strong>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => toggleTagNames(folderTagNames, false)}
                  >
                    Отключить все теги из папок
                  </Button>
                </div>
                <div className="library-workflow-top-tags__items">
                  {folderTagNames.map((name) => (
                    <label
                      className="library-workflow-top-tags__option"
                      key={name.toLocaleLowerCase()}
                    >
                      <input
                        type="checkbox"
                        checked={includedFolderTags.some(
                          (included) => included.toLocaleLowerCase() === name.toLocaleLowerCase(),
                        )}
                        onChange={(event) => toggleTag(name, event.currentTarget.checked)}
                      />
                      <span>{name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div
                className="library-workflow-top-tags__section"
                role="group"
                aria-label="Добавлены вручную"
              >
                <strong>Добавлены вручную</strong>
                {sharedTags.length > 0 && (
                  <div className="library-workflow-top-tags__manual">
                    {sharedTags.map((name) => (
                      <Chip
                        key={name.toLocaleLowerCase()}
                        label={name}
                        className="library-tag-chip"
                        onRemove={() => toggleSharedTag(name)}
                        removeLabel={`Удалить общий тег «${name}»`}
                      />
                    ))}
                  </div>
                )}
                <LibraryTagPicker
                  label="Добавить тег…"
                  ariaLabel="Добавить тег…"
                  tags={availableTagNames}
                  allTags={availableTagNames}
                  selectedTags={sharedTags}
                  tagTypesByName={pickerTagTypes}
                  portalContainer={workflowContentElement}
                  onToggle={toggleSharedTag}
                  onCreateTag={createSharedTag}
                  defaultTagType="general"
                  emptyLabel="Нет"
                  className="library-folder-import__tag-picker"
                />
              </div>
            </section>
            <div
              className="library-workflow-track-list"
              aria-label="Найденные записи"
              ref={containerRef}
            >
              {importSections.map((section) => {
                const rows = importRows.filter((row) => row.section === section.id);
                if (rows.length === 0) return null;
                return (
                  <section
                    className="library-workflow-track-section"
                    aria-label={section.label}
                    key={section.id}
                  >
                    <h3>{section.label}</h3>
                    {rows.map(({ track, existing, matchKind, addedTags }) => {
                      const fileRef = track.sourcePaths[0] ?? '';
                      const trackId = `library-workflow-${fileRef}`;
                      return (
                        <div className="library-workflow-track-entry" key={track.contentHash}>
                          <LibraryWorkflowTrackRow
                            fileRef={fileRef}
                            playablePath={fileRef || undefined}
                            tagNames={addedTags}
                            existingTagNames={existing?.tags}
                            tagTypesByName={pickerTagTypes}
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
                  </section>
                );
              })}
            </div>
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
                  disabled={busy}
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
