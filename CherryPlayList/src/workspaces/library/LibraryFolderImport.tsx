import { Button } from '@cherryplay/components';
import { ipcService } from '@shared/services/ipcService';
import React, { useEffect, useRef, useState } from 'react';

import type { FolderImportPlan } from '../../../Domains/Library/folderImportPlan';

import type { LibraryTagType } from './libraryData';
import { LibraryTagPicker } from './LibraryTagPicker';

interface PreviewResult {
  plan: FolderImportPlan;
  fileCount: number;
  scanErrors: Array<{ path: string; error: string }>;
}

interface ApplyResult {
  imported: string[];
  alreadyImported: string[];
  failed: Array<{ path: string; error: string }>;
}

interface Props {
  disabled: boolean;
  onComplete: () => Promise<void>;
  existingTagTypes: Record<string, LibraryTagType>;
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

const sourceLocation = (path: string): string =>
  path.replace(/[\\/][^\\/]+$/, '') || 'Корень папки';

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
}) => {
  const [folder, setFolder] = useState<string | null>(null);
  const [sharedTags, setSharedTags] = useState<string[]>([]);
  const [sharedTagTypes, setSharedTagTypes] = useState<Record<string, LibraryTagType>>({});
  const [removedTagNames, setRemovedTagNames] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [sourcePlan, setSourcePlan] = useState<FolderImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0, currentPath: '' });
  const [message, setMessage] = useState('');
  const [failures, setFailures] = useState<Array<{ path: string; error: string }>>([]);
  const activeJobId = useRef<string | null>(null);
  const activeTask = useRef<Promise<unknown> | null>(null);
  const folderTagNames = sourcePlan?.tags.map((tag) => tag.name) ?? [];
  const availableTagNames = Array.from(
    new Set([...Object.keys(existingTagTypes), ...folderTagNames]),
  );
  const pickerTagTypes = { ...existingTagTypes, ...sharedTagTypes };
  useEffect(
    () =>
      ipcService.on('library:folderImportProgress', (value) => {
        if (value && typeof value === 'object') {
          const update = value as {
            jobId?: unknown;
            processed?: unknown;
            total?: unknown;
          };
          if (
            typeof update.processed === 'number' &&
            typeof update.total === 'number' &&
            update.jobId === activeJobId.current
          ) {
            setProgress({
              processed: update.processed,
              total: update.total,
              currentPath: '',
            });
          }
        }
      }),
    [],
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dialogOpen || dialog.open) return;
    dialog.showModal();
  }, [dialogOpen]);
  const prepare = async (
    path: string,
    tags = sharedTags,
    tagTypes = sharedTagTypes,
    removedNames = removedTagNames,
  ) => {
    setBusy(true);
    setMessage('Сканирование папки…');
    setProgress({ processed: 0, total: 0, currentPath: '' });
    const jobId = crypto.randomUUID();
    activeJobId.current = jobId;
    const names = tags.map((tag) => tag.trim()).filter(Boolean);
    try {
      const task = ipcService.invoke<PreviewResult>('library:previewFolderImport', {
        path,
        sharedTagNames: names,
        jobId,
      });
      activeTask.current = task;
      const result = await task;
      setSourcePlan(result.plan);
      setFolder(path);
      setPreview({
        ...result,
        plan: planWithSharedTags(result.plan, tags, tagTypes, existingTagTypes, removedNames),
      });
      setMessage('');
    } catch (error) {
      if (isAbortError(error)) {
        setMessage('Импорт отменён');
        setPreview(null);
        setFolder(null);
        setDialogOpen(false);
        dialogRef.current?.close();
      } else {
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (activeJobId.current === jobId) activeJobId.current = null;
      activeTask.current = null;
      setBusy(false);
    }
  };
  const toggleTag = (name: string, selected: boolean) => {
    const normalized = name.toLocaleLowerCase();
    const names = selected
      ? removedTagNames.filter((item) => item.toLocaleLowerCase() !== normalized)
      : [...removedTagNames, name];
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
  const chooseFolder = async () => {
    try {
      setDialogOpen(true);
      const path = await ipcService.showFolderDialog({
        title: 'Выберите папку со старой библиотекой',
      });
      if (path) {
        setRemovedTagNames([]);
        setSharedTags([]);
        setSharedTagTypes({});
        setSourcePlan(null);
        await prepare(path, [], {}, []);
      } else {
        setDialogOpen(false);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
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
    if (busy) {
      void cancelActiveJob();
      return;
    }
    setPreview(null);
    setFolder(null);
    setDialogOpen(false);
    dialogRef.current?.close();
  };
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      ) {
        closeDialog();
      }
    };
    dialog.addEventListener('click', handleBackdropClick);
    return () => dialog.removeEventListener('click', handleBackdropClick);
  });
  const apply = async () => {
    if (!preview) return;
    setBusy(true);
    const jobId = crypto.randomUUID();
    activeJobId.current = jobId;
    try {
      const task = ipcService.invoke<ApplyResult & { snapshot: unknown }>('library:importFolder', {
        plan: preview.plan,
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
      setFolder(null);
      setDialogOpen(false);
      dialogRef.current?.close();
    } catch (error) {
      if (isAbortError(error)) {
        setMessage('Импорт отменён');
        setPreview(null);
        setFolder(null);
        setDialogOpen(false);
        dialogRef.current?.close();
      } else {
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      activeJobId.current = null;
      activeTask.current = null;
      setBusy(false);
    }
  };
  return (
    <section className="library-folder-import" aria-label="Импорт папки библиотеки">
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled || busy}
        onClick={() => setDialogOpen(true)}
      >
        Импортировать папку…
      </Button>
      {dialogOpen && (
        <dialog
          ref={dialogRef}
          className="library-folder-import__preview"
          aria-labelledby="library-folder-import-title"
          onCancel={(event) => {
            event.preventDefault();
            closeDialog();
          }}
        >
          <div className="library-folder-import__content">
            <h2 id="library-folder-import-title">Импорт папки</h2>
            {!folder && <p>Выберите папку, из которой нужно перенести музыку.</p>}
            {folder && (
              <strong>Источник: {folder.split(/[\\/]/).filter(Boolean).pop() ?? folder}</strong>
            )}
            {!folder && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void chooseFolder()}
              >
                Выбрать папку
              </Button>
            )}
            {busy && (
              <div aria-live="polite">
                <p>
                  {progress.total
                    ? `Обработано ${progress.processed} из ${progress.total}`
                    : 'Подсчёт файлов…'}
                </p>
                {progress.total === 0 ? (
                  <progress aria-label="Сканирование папок" />
                ) : (
                  <progress
                    aria-label="Прогресс сканирования"
                    max={progress.total}
                    value={progress.processed}
                  />
                )}
                <Button variant="secondary" size="sm" onClick={() => void cancelActiveJob()}>
                  {progress.total ? 'Отменить сканирование' : 'Остановить импорт'}
                </Button>
              </div>
            )}
            {preview && (
              <>
                <div className="library-folder-import__summary">
                  <span>Аудиофайлов найдено</span>
                  <strong>{preview.fileCount}</strong>
                  <span>Записей после объединения копий</span>
                  <strong>{preview.plan.tracks.length}</strong>
                  <div className="library-folder-import__rescan">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => void prepare(folder)}
                    >
                      Пересканировать
                    </Button>
                  </div>
                </div>
                <section className="library-folder-import__shared-tags" aria-label="Общие теги">
                  <h3>Общие теги</h3>
                  <p>Выбранные теги будут назначены каждой записи.</p>
                  <LibraryTagPicker
                    label="Общие теги"
                    ariaLabel="Общие теги для импорта"
                    tags={availableTagNames}
                    allTags={availableTagNames}
                    selectedTags={sharedTags}
                    tagTypesByName={pickerTagTypes}
                    portalContainer={dialogRef.current}
                    onToggle={(tag) => {
                      const normalized = tag.toLocaleLowerCase();
                      const changedTags = sharedTags.some(
                        (item) => item.toLocaleLowerCase() === normalized,
                      )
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
                    }}
                    onCreateTag={(tag, type) => {
                      const normalized = tag.toLocaleLowerCase();
                      const tags = [...sharedTags, tag];
                      const types = { ...sharedTagTypes, [normalized]: type };
                      setSharedTags(tags);
                      setSharedTagTypes(types);
                      if (sourcePlan)
                        setPreview(
                          (current) =>
                            current && {
                              ...current,
                              plan: planWithSharedTags(
                                sourcePlan,
                                tags,
                                types,
                                existingTagTypes,
                                removedTagNames,
                              ),
                            },
                        );
                    }}
                    defaultTagType="general"
                    emptyLabel="Нет"
                    className="library-folder-import__tag-picker"
                  />
                  {sharedTags.length > 0 && (
                    <p className="library-folder-import__selected-tags">
                      Общих тегов выбрано: {sharedTags.length}
                    </p>
                  )}
                </section>
                <section className="library-folder-import__folder-tags">
                  <h3>Теги из папок</h3>
                  <p>Снимите отметку у тегов, которые не нужно переносить.</p>
                  <div className="library-folder-import__tags">
                    {(sourcePlan?.tags ?? []).map((sourceTag) => {
                      const tag =
                        preview.plan.tags.find(
                          (item) =>
                            item.name.toLocaleLowerCase() === sourceTag.name.toLocaleLowerCase(),
                        ) ?? sourceTag;
                      return (
                        <label key={tag.name}>
                          <input
                            type="checkbox"
                            checked={
                              !removedTagNames.some(
                                (name) => name.toLocaleLowerCase() === tag.name.toLocaleLowerCase(),
                              )
                            }
                            onChange={(event) => toggleTag(tag.name, event.target.checked)}
                          />
                          {tag.name} <small>({tag.type})</small>
                        </label>
                      );
                    })}
                  </div>
                </section>
                {preview.scanErrors.length > 0 && (
                  <ul className="library-folder-import__failures" aria-label="Ошибки сканирования">
                    {preview.scanErrors.map((failure) => (
                      <li key={failure.path}>
                        {sourceLocation(failure.path)}: {failure.error}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="library-folder-import__actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setPreview(null);
                      setFolder(null);
                      setDialogOpen(false);
                      dialogRef.current?.close();
                    }}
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
                </div>
              </>
            )}
            {!preview && !busy && (
              <div className="library-folder-import__actions">
                <Button variant="secondary" size="sm" onClick={closeDialog}>
                  Отмена
                </Button>
              </div>
            )}
          </div>
        </dialog>
      )}
      {message && <p role="status">{message}</p>}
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
