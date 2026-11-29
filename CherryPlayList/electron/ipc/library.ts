import { stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { app, BrowserWindow, dialog, ipcMain } from 'electron';

import { TagType } from '../../Domains/Library';
import { LibraryApplication } from '../../Domains/Library/application.js';
import type { LibrarySnapshot } from '../../Domains/Library/contracts.js';
import { NodeLibraryFileStore } from '../../Domains/Library/fileStore.js';
import {
  buildFolderImportPlan,
  buildImportPlan,
  type FolderImportPlan,
} from '../../Domains/Library/folderImportPlan.js';
import { Library } from '../../Domains/Library/library.js';
import type { LibraryScanChange, LibraryScanPlan } from '../../Domains/Library/libraryScanPlan.js';
import { FileLibraryRepository } from '../../Domains/Library/repository.js';
import { analyzeTempo, type TempoCandidate } from '../audio/tempoAnalyzer.js';
import { isAudioFile } from '../utils/fsHelpers.js';

import { scanFolderForAudio, scanImportSources } from './libraryFolderScan.js';

let selectedDirectory: string | undefined;
let operationQueue: Promise<void> = Promise.resolve();
const folderImportJobs = new Map<string, { controller: AbortController; committing: boolean }>();
const scanJobs = new Map<string, { controller: AbortController }>();
let bpmAnalysisJob: { jobId: string; controller: AbortController } | undefined;

const withScanJob = async <T>(jobId: string, action: (signal: AbortSignal) => Promise<T>) => {
  if (scanJobs.has(jobId)) throw new Error('Операция с таким идентификатором уже выполняется');
  const controller = new AbortController();
  scanJobs.set(jobId, { controller });
  try {
    return await action(controller.signal);
  } finally {
    scanJobs.delete(jobId);
  }
};

const withFolderImportJob = async <T>(
  jobId: string,
  action: (signal: AbortSignal, onCommit: () => void) => Promise<T>,
) => {
  if (folderImportJobs.has(jobId))
    throw new Error('Операция с таким идентификатором уже выполняется');
  const job = { controller: new AbortController(), committing: false };
  folderImportJobs.set(jobId, job);
  try {
    return await action(job.controller.signal, () => {
      job.committing = true;
    });
  } finally {
    folderImportJobs.delete(jobId);
  }
};

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
const isNumberArray = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item: unknown) => typeof item === 'number');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isLibraryScanPlan = (value: unknown): value is LibraryScanPlan => {
  if (!isRecord(value) || !Array.isArray(value.tags) || !Array.isArray(value.tracks)) return false;
  const tagsAreValid = value.tags.every(
    (tag: unknown) => isRecord(tag) && typeof tag.name === 'string' && typeof tag.type === 'string',
  );
  const tracksAreValid = value.tracks.every((track: unknown): track is LibraryScanChange => {
    if (
      !isRecord(track) ||
      typeof track.kind !== 'string' ||
      !['new-track', 'attach-path', 'changed-path', 'tempo'].includes(track.kind) ||
      !Array.isArray(track.fileRefs) ||
      !track.fileRefs.every((fileRef: unknown) => typeof fileRef === 'string') ||
      typeof track.contentHash !== 'string' ||
      !Array.isArray(track.tagNames) ||
      !track.tagNames.every((name: unknown) => typeof name === 'string')
    )
      return false;
    if (track.existingTrackId !== undefined && typeof track.existingTrackId !== 'string')
      return false;
    if (track.previousContentHash !== undefined && typeof track.previousContentHash !== 'string')
      return false;
    return (
      track.resolution === undefined ||
      (typeof track.resolution === 'string' &&
        ['new-track', 'same-track'].includes(track.resolution))
    );
  });
  return tagsAreValid && tracksAreValid;
};

const repositoryFor = (): FileLibraryRepository => new FileLibraryRepository();
const catalogRefFor = (directory: string): string => join(directory, 'library.json');

const serialize = async <T>(action: () => Promise<T>): Promise<T> => {
  const previous = operationQueue;
  let release!: () => void;
  operationQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await action();
  } finally {
    release();
  }
};

const requireDirectory = (): string => {
  if (!selectedDirectory) throw new Error('Сначала выберите папку библиотеки');
  return selectedDirectory;
};

const applicationFor = (directory: string): LibraryApplication =>
  new LibraryApplication(repositoryFor(), catalogRefFor(directory), new NodeLibraryFileStore());

type LibraryUiSnapshot = Omit<LibrarySnapshot, 'tracks'> & {
  tracks: Array<LibrarySnapshot['tracks'][number] & { resolvedFilePath: string | null }>;
};

const resolvePlayablePath = async (
  directory: string,
  fileRefs: string[],
): Promise<string | null> => {
  const root = resolve(directory);
  for (const fileRef of fileRefs) {
    const candidate = isAbsolute(fileRef) ? resolve(fileRef) : resolve(root, fileRef);
    if (!isAbsolute(fileRef)) {
      const relativePath = relative(root, candidate);
      if (relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath))
        continue;
    }
    try {
      if ((await stat(candidate)).isFile() && isAudioFile(candidate)) return candidate;
    } catch {
      continue;
    }
  }
  return null;
};

const snapshotFor = async (directory: string): Promise<LibraryUiSnapshot> => {
  const result = await repositoryFor().load(catalogRefFor(directory));
  if (result.status === 'not-found') throw new Error('Каталог библиотеки не найден');
  if (result.status === 'corrupt') throw new Error('Каталог библиотеки повреждён');
  if (result.status !== 'found')
    throw new Error(`Не удалось прочитать библиотеку: ${String(result.error)}`);
  return {
    ...result.snapshot,
    tracks: await Promise.all(
      result.snapshot.tracks.map(async (track) => ({
        ...track,
        resolvedFilePath: await resolvePlayablePath(
          directory,
          track.fileRefs ?? (track.fileRef ? [track.fileRef] : []),
        ),
      })),
    ),
  };
};

const normalizeTempoCandidates = (candidates: TempoCandidate[]): TempoCandidate[] =>
  candidates.slice(0, 5).map((candidate) => ({
    bpm: Math.round(candidate.bpm),
    timeSignature: candidate.timeSignature,
    ...(candidate.tpm !== undefined ? { tpm: Math.round(candidate.tpm) } : {}),
  }));

const analyzePreviewTracks = async <T extends { tempoCandidates?: TempoCandidate[] }>(
  tracks: T[],
  pathFor: (track: T) => string | undefined,
  signal: AbortSignal,
  report: (processed: number, total: number, path: string) => void,
  errors: Array<{ path: string; error: string }>,
): Promise<void> => {
  const eligible = tracks.flatMap((track) => {
    const path = pathFor(track);
    return path ? [{ track, path }] : [];
  });
  for (const [index, { track, path }] of eligible.entries()) {
    signal.throwIfAborted();
    report(index, eligible.length, path);
    try {
      const candidates = normalizeTempoCandidates(await analyzeTempo(path, signal));
      signal.throwIfAborted();
      if (candidates.length) track.tempoCandidates = candidates;
      else errors.push({ path, error: 'Не удалось определить BPM' });
    } catch (error) {
      signal.throwIfAborted();
      errors.push({
        path,
        error: `BPM: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    report(index + 1, eligible.length, path);
  }
};

const success = <T>(data: T) => ({ success: true as const, data });
const failure = (error: unknown) => ({
  success: false as const,
  error: error instanceof Error ? error.message : String(error),
});

const withResult = <T>(action: () => Promise<T>) =>
  serialize(async () => {
    try {
      return success(await action());
    } catch (error) {
      return failure(error);
    }
  });

export const registerLibraryHandlers = (): void => {
  ipcMain.handle('library:cancelBpmAnalysis', (_event, payload: { jobId?: unknown }) => {
    if (typeof payload?.jobId !== 'string' || !payload.jobId)
      return failure(new Error('Некорректный идентификатор анализа'));
    const cancelled = bpmAnalysisJob?.jobId === payload.jobId;
    if (cancelled) bpmAnalysisJob?.controller.abort();
    return success({ cancelled });
  });

  ipcMain.handle('library:analyzeMissingBpm', async (event, payload: { jobId?: unknown }) => {
    if (typeof payload?.jobId !== 'string' || !payload.jobId)
      return failure(new Error('Некорректный идентификатор анализа'));
    if (bpmAnalysisJob) return failure(new Error('Анализ BPM уже выполняется'));
    const job = { jobId: payload.jobId, controller: new AbortController() };
    bpmAnalysisJob = job;
    try {
      const directory = requireDirectory();
      const snapshot = await snapshotFor(directory);
      const tracks = snapshot.tracks.filter((track) => track.bpm === undefined);
      const errors: Array<{ trackId: string; path: string; error: string }> = [];
      let analyzed = 0;
      let completed = 0;
      for (const track of tracks) {
        if (job.controller.signal.aborted) break;
        const path =
          track.resolvedFilePath ?? resolve(directory, track.fileRef || track.fileRefs?.[0] || '');
        try {
          event.sender.send('library:bpmAnalysisProgress', {
            jobId: job.jobId,
            completed,
            total: tracks.length,
            trackId: track.id,
            path,
          });
          if (!track.resolvedFilePath) throw new Error('Аудиофайл недоступен');
          const candidates = await analyzeTempo(track.resolvedFilePath, job.controller.signal);
          if (job.controller.signal.aborted) break;
          const normalized = normalizeTempoCandidates(candidates);
          const saved = await serialize(async () => {
            if (job.controller.signal.aborted) return false;
            if (selectedDirectory !== directory) throw new Error('Библиотека была изменена');
            const library = await Library.open(repositoryFor(), catalogRefFor(directory));
            const current = library.tracks().find((item) => item.id === track.id);
            if (!current || current.contentHash !== track.contentHash) return false;
            const currentPath = await resolvePlayablePath(directory, [...current.fileRefs]);
            if (currentPath !== track.resolvedFilePath || job.controller.signal.aborted)
              return false;
            library.setTempoCandidates(track.id, normalized);
            const candidate = normalized[0];
            const applyBpm = candidate !== undefined && current.bpm === undefined;
            if (applyBpm) {
              library.setBpm(track.id, candidate.bpm);
              if (current.timeSignature === undefined)
                library.setTimeSignature(track.id, candidate.timeSignature);
              const tpmCandidate = current.timeSignature
                ? (normalized.find(
                    (item) =>
                      item.timeSignature === current.timeSignature &&
                      item.bpm === candidate.bpm &&
                      item.tpm !== undefined,
                  ) ?? candidate)
                : candidate;
              if (tpmCandidate?.tpm !== undefined) library.setTpm(track.id, tpmCandidate.tpm);
            }
            await library.save();
            return applyBpm;
          });
          if (saved) analyzed += 1;
          if (!normalized.length) throw new Error('Не удалось определить BPM');
        } catch (error) {
          if (job.controller.signal.aborted) break;
          errors.push({
            trackId: track.id,
            path,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        completed += 1;
        event.sender.send('library:bpmAnalysisProgress', {
          jobId: job.jobId,
          completed,
          total: tracks.length,
          trackId: track.id,
          path,
        });
      }
      if (selectedDirectory !== directory) throw new Error('Библиотека была изменена');
      return success({
        snapshot: await snapshotFor(directory),
        analyzed,
        errors,
        cancelled: job.controller.signal.aborted,
      });
    } catch (error) {
      return failure(error);
    } finally {
      if (bpmAnalysisJob === job) bpmAnalysisJob = undefined;
    }
  });

  ipcMain.handle('library:analyzeAndStoreTempo', async (_event, payload: { trackId?: unknown }) => {
    try {
      if (typeof payload?.trackId !== 'string') throw new Error('Не указан трек');
      const directory = requireDirectory();
      const snapshot = await snapshotFor(directory);
      const track = snapshot.tracks.find((item) => item.id === payload.trackId);
      if (!track) throw new Error('Трек не найден');
      if (!track.resolvedFilePath) throw new Error('Аудиофайл недоступен');
      const candidates = normalizeTempoCandidates(await analyzeTempo(track.resolvedFilePath));
      return await serialize(async () => {
        if (selectedDirectory !== directory) throw new Error('Библиотека была изменена');
        const library = await Library.open(repositoryFor(), catalogRefFor(directory));
        const current = library.tracks().find((item) => item.id === track.id);
        if (
          !current ||
          current.contentHash !== track.contentHash ||
          (await resolvePlayablePath(directory, [...current.fileRefs])) !== track.resolvedFilePath
        )
          throw new Error('Аудиофайл трека изменился во время анализа');
        library.setTempoCandidates(track.id, candidates);
        await library.save();
        return success({ candidates, snapshot: await snapshotFor(directory) });
      });
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('library:analyzeTempo', async (_event, payload: { trackId?: unknown }) => {
    try {
      if (typeof payload?.trackId !== 'string') throw new Error('Не указан трек');
      const snapshot = await snapshotFor(requireDirectory());
      const track = snapshot.tracks.find((item) => item.id === payload.trackId);
      if (!track) throw new Error('Трек не найден');
      if (!track.resolvedFilePath) throw new Error('Аудиофайл недоступен');
      return success(await analyzeTempo(track.resolvedFilePath));
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle('library:chooseCatalog', () =>
    withResult(async () => {
      const owner = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      const result = await dialog.showOpenDialog(owner, {
        title: 'Выберите папку библиотеки',
        defaultPath: selectedDirectory ?? app.getPath('music'),
        properties: ['openDirectory', 'createDirectory'],
      });
      const directory = result.filePaths[0];
      if (result.canceled || !directory) return null;
      const created = await LibraryApplication.createLibrary(repositoryFor(), directory);
      if (created.status === 'error') {
        throw new Error(`Не удалось открыть каталог библиотеки: ${String(created.error)}`);
      }
      const snapshot = await snapshotFor(directory);
      selectedDirectory = directory;
      return {
        status: created.status,
        catalogRef: catalogRefFor(directory),
        selectedDirectory: directory,
        snapshot,
      };
    }),
  );

  ipcMain.handle('library:getSnapshot', () =>
    withResult(async () => snapshotFor(requireDirectory())),
  );

  ipcMain.handle(
    'library:previewScan',
    (event, payload: { jobId?: unknown; analyzeBpm?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.jobId !== 'string' || !payload.jobId)
          throw new Error('Некорректный идентификатор сканирования');
        return withScanJob(payload.jobId, async (signal) => {
          const { files, errors } = await scanFolderForAudio(
            directory,
            (progress) =>
              event.sender.send('library:scanProgress', {
                ...progress,
                stage: 'files',
                jobId: payload.jobId,
              }),
            signal,
          );
          const plan = await applicationFor(directory).previewLibraryScan(files);
          const playablePathsByFileRef = Object.fromEntries(
            files.map((file) => [file.relativePath.split('\\').join('/'), file.path]),
          );
          if (payload.analyzeBpm === true) {
            const snapshot = await snapshotFor(directory);
            const normalizeRef = (value: string) =>
              value.replace(/[\\/]+/g, '/').toLocaleLowerCase();
            const plannedRefs = new Set(
              plan.tracks.flatMap((track) => track.fileRefs.map(normalizeRef)),
            );
            const plannedIds = new Set(plan.tracks.map((track) => track.existingTrackId));
            for (const track of snapshot.tracks) {
              if (track.bpm !== undefined || !track.contentHash || plannedIds.has(track.id))
                continue;
              const file = files.find(
                (item) =>
                  item.contentHash === track.contentHash &&
                  !plannedRefs.has(normalizeRef(item.relativePath)) &&
                  (track.fileRefs ?? [track.fileRef]).some(
                    (ref) =>
                      normalizeRef(isAbsolute(ref) ? relative(directory, ref) : ref) ===
                      normalizeRef(item.relativePath),
                  ),
              );
              if (!file) continue;
              const fileRef = file.relativePath.replace(/\\/g, '/');
              plan.tracks.push({
                kind: 'tempo',
                existingTrackId: track.id,
                contentHash: file.contentHash,
                fileRefs: [fileRef],
                tagNames: [],
              });
              plannedRefs.add(normalizeRef(fileRef));
            }
            await analyzePreviewTracks(
              plan.tracks,
              (track) => {
                const existing = snapshot.tracks.find((item) => item.id === track.existingTrackId);
                if (track.kind === 'attach-path' && existing?.bpm !== undefined) return undefined;
                return playablePathsByFileRef[track.fileRefs[0] ?? ''];
              },
              signal,
              (processed, total, currentPath) =>
                event.sender.send('library:scanProgress', {
                  processed,
                  total,
                  currentPath,
                  stage: 'bpm',
                  jobId: payload.jobId,
                }),
              errors,
            );
            plan.tracks = plan.tracks.filter(
              (track) => track.kind !== 'tempo' || track.tempoCandidates?.length,
            );
          }
          return { plan, fileCount: files.length, scanErrors: errors, playablePathsByFileRef };
        });
      }),
  );

  ipcMain.handle('library:applyScan', (_event, payload: { plan?: unknown; jobId?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (!isLibraryScanPlan(payload?.plan) || typeof payload.jobId !== 'string' || !payload.jobId)
        throw new Error('Некорректный план сканирования');
      await applicationFor(directory).applyLibraryScan(payload.plan);
      return { snapshot: await snapshotFor(directory) };
    }),
  );

  ipcMain.handle('library:cancelScan', (_event, payload: { jobId?: unknown }) => {
    if (typeof payload?.jobId !== 'string' || !payload.jobId)
      return failure(new Error('Некорректный идентификатор сканирования'));
    const job = scanJobs.get(payload.jobId);
    if (!job) return success({ cancelled: false });
    job.controller.abort(new Error('Сканирование отменено'));
    return success({ cancelled: true });
  });

  ipcMain.handle('library:importFile', (_event, payload: { path?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (typeof payload?.path !== 'string' || !isAudioFile(payload.path)) {
        throw new Error('Выберите аудиофайл');
      }
      const fileRef = payload.path;
      const imported = await applicationFor(directory).importFile(fileRef);
      return { ...imported, snapshot: await snapshotFor(directory) };
    }),
  );

  ipcMain.handle(
    'library:previewImport',
    (
      event,
      payload: {
        sources?: unknown;
        sharedTagNames?: unknown;
        jobId?: unknown;
        analyzeBpm?: unknown;
      },
    ) =>
      withResult(async () => {
        if (
          !Array.isArray(payload?.sources) ||
          !payload.sources.every(
            (source: unknown) =>
              isRecord(source) &&
              (source.kind === 'file' || source.kind === 'folder') &&
              typeof source.path === 'string' &&
              source.path.trim().length > 0,
          ) ||
          payload.sources.length === 0 ||
          typeof payload.jobId !== 'string' ||
          !payload.jobId ||
          (payload.sharedTagNames !== undefined && !isStringArray(payload.sharedTagNames))
        )
          throw new Error('Некорректные данные импорта');
        return withFolderImportJob(payload.jobId, async (signal) => {
          const { files, errors } = await scanImportSources(
            payload.sources as Array<{ kind: 'file' | 'folder'; path: string }>,
            (progress) =>
              event.sender.send('library:folderImportProgress', {
                ...progress,
                stage: 'files',
                jobId: payload.jobId,
              }),
            signal,
          );
          if (files.length === 0 && errors.length > 0)
            throw new Error(errors[0]?.error ?? 'Не удалось прочитать источники');
          const plan = buildImportPlan(
            files.map((file) => ({
              path: file.path,
              contentHash: file.contentHash,
              tagNames: file.tagNames,
            })),
          );
          const matches = await applicationFor(requireDirectory()).previewImportMatches(
            plan,
            signal,
          );
          const matchesByContentHash = Object.fromEntries(
            plan.tracks.flatMap((track, index) => {
              const match = matches[index];
              return match ? [[track.contentHash, match]] : [];
            }),
          );
          if (payload.analyzeBpm === true) {
            const snapshot = await snapshotFor(requireDirectory());
            await analyzePreviewTracks(
              plan.tracks,
              (track) => {
                const match = matchesByContentHash[track.contentHash];
                const existing = snapshot.tracks.find((item) => item.id === match?.trackId);
                return existing?.bpm === undefined ? track.sourcePaths[0] : undefined;
              },
              signal,
              (processed, total, currentPath) =>
                event.sender.send('library:folderImportProgress', {
                  processed,
                  total,
                  currentPath,
                  stage: 'bpm',
                  jobId: payload.jobId,
                }),
              errors,
            );
          }
          return { plan, fileCount: files.length, scanErrors: errors, matchesByContentHash };
        });
      }),
  );

  ipcMain.handle(
    'library:previewFolderImport',
    (event, payload: { path?: unknown; sharedTagNames?: unknown; jobId?: unknown }) =>
      withResult(async () => {
        if (
          typeof payload?.path !== 'string' ||
          typeof payload.jobId !== 'string' ||
          !Array.isArray(payload.sharedTagNames) ||
          !payload.sharedTagNames.every((tag) => typeof tag === 'string')
        )
          throw new Error('Некорректные данные импорта');
        const { files, errors } = await withFolderImportJob(payload.jobId, (signal) =>
          scanFolderForAudio(
            payload.path as string,
            (progress) =>
              event.sender.send('library:folderImportProgress', {
                ...progress,
                stage: 'files',
                jobId: payload.jobId,
              }),
            signal,
          ),
        );
        if (files.length === 0 && errors.length > 0)
          throw new Error(errors[0]?.error ?? 'Не удалось прочитать папку');
        return {
          plan: buildFolderImportPlan(payload.path, files, payload.sharedTagNames),
          fileCount: files.length,
          scanErrors: errors,
        };
      }),
  );

  ipcMain.handle('library:importFolder', (_event, payload: { plan?: unknown; jobId?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (!payload?.plan || typeof payload.plan !== 'object' || typeof payload.jobId !== 'string')
        throw new Error('Нет плана импорта');
      const result = await withFolderImportJob(payload.jobId, (signal, onCommit) =>
        applicationFor(directory).importFolder(payload.plan as FolderImportPlan, signal, onCommit),
      );
      return { ...result, snapshot: await snapshotFor(directory) };
    }),
  );

  ipcMain.handle('library:cancelFolderImport', (_event, payload: { jobId?: unknown }) => {
    if (typeof payload?.jobId !== 'string')
      return { success: false, error: 'Некорректная операция' };
    const job = folderImportJobs.get(payload.jobId);
    if (!job || job.committing) return { success: true, data: { cancelled: false } };
    const error = new Error('Операция отменена');
    error.name = 'AbortError';
    job.controller.abort(error);
    return { success: true, data: { cancelled: true } };
  });

  ipcMain.handle('library:createTag', (_event, payload: { name?: unknown; type?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (
        typeof payload?.name !== 'string' ||
        !Object.values(TagType).includes(payload.type as TagType)
      ) {
        throw new Error('Некорректные данные тега');
      }
      await applicationFor(directory).createTag(payload.name, payload.type as TagType);
      return snapshotFor(directory);
    }),
  );

  ipcMain.handle('library:createGroup', (_event, payload: { trackIds?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (!isStringArray(payload?.trackIds)) {
        throw new Error('Некорректный список записей');
      }
      await applicationFor(directory).createTrackGroup(payload.trackIds);
      return snapshotFor(directory);
    }),
  );

  ipcMain.handle(
    'library:assignTagToTrack',
    (_event, payload: { trackId?: unknown; tagId?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.trackId !== 'string' || typeof payload.tagId !== 'string') {
          throw new Error('Некорректные данные назначения тега');
        }
        await applicationFor(directory).assignTagToTrack(payload.trackId, payload.tagId);
        return snapshotFor(directory);
      }),
  );

  ipcMain.handle(
    'library:removeTagFromTrack',
    (_event, payload: { trackId?: unknown; tagId?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.trackId !== 'string' || typeof payload.tagId !== 'string') {
          throw new Error('Некорректные данные тега');
        }
        await applicationFor(directory).removeTagFromTrack(payload.trackId, payload.tagId);
        return snapshotFor(directory);
      }),
  );

  ipcMain.handle(
    'library:removeTagFromGroup',
    (_event, payload: { groupId?: unknown; tagId?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.groupId !== 'string' || typeof payload.tagId !== 'string') {
          throw new Error('Некорректные данные тега');
        }
        await applicationFor(directory).removeTagFromGroup(payload.groupId, payload.tagId);
        return snapshotFor(directory);
      }),
  );

  ipcMain.handle(
    'library:assignTagToGroup',
    (_event, payload: { groupId?: unknown; tagId?: unknown; selectedTrackIds?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (
          typeof payload?.groupId !== 'string' ||
          typeof payload.tagId !== 'string' ||
          (payload.selectedTrackIds !== undefined && !isStringArray(payload.selectedTrackIds))
        ) {
          throw new Error('Некорректные данные назначения тега');
        }
        await applicationFor(directory).assignTagToGroup(
          payload.groupId,
          payload.tagId,
          payload.selectedTrackIds,
        );
        return snapshotFor(directory);
      }),
  );

  ipcMain.handle('library:setTpm', (_event, payload: { trackId?: unknown; tpm?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (typeof payload?.trackId !== 'string' || typeof payload.tpm !== 'number')
        throw new Error('Некорректные данные TPM');
      const library = await Library.open(repositoryFor(), catalogRefFor(directory));
      library.setTpm(payload.trackId, payload.tpm);
      await library.save();
      return snapshotFor(directory);
    }),
  );

  ipcMain.handle('library:setBpm', (_event, payload: { trackId?: unknown; bpm?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (typeof payload?.trackId !== 'string' || typeof payload.bpm !== 'number') {
        throw new Error('Некорректные данные BPM');
      }
      const library = await Library.open(repositoryFor(), catalogRefFor(directory));
      library.setBpm(payload.trackId, payload.bpm);
      await library.save();
      return snapshotFor(directory);
    }),
  );

  ipcMain.handle(
    'library:setTimeSignature',
    (_event, payload: { trackId?: unknown; timeSignature?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.trackId !== 'string' || typeof payload.timeSignature !== 'string') {
          throw new Error('Некорректный музыкальный размер');
        }
        const library = await Library.open(repositoryFor(), catalogRefFor(directory));
        library.setTimeSignature(payload.trackId, payload.timeSignature);
        await library.save();
        return snapshotFor(directory);
      }),
  );

  ipcMain.handle(
    'library:setBpmFromTaps',
    (_event, payload: { trackId?: unknown; timestamps?: unknown }) =>
      withResult(async () => {
        const directory = requireDirectory();
        if (typeof payload?.trackId !== 'string' || !isNumberArray(payload.timestamps)) {
          throw new Error('Некорректные данные замера BPM');
        }
        const bpm = await applicationFor(directory).setBpmFromTaps(
          payload.trackId,
          payload.timestamps,
        );
        return { bpm, snapshot: await snapshotFor(directory) };
      }),
  );

  ipcMain.handle('library:filterByTags', (_event, payload: { tagIds?: unknown }) =>
    withResult(async () => {
      if (!isStringArray(payload?.tagIds)) {
        throw new Error('Некорректный список тегов');
      }
      return applicationFor(requireDirectory()).filterByTags(payload.tagIds);
    }),
  );

  ipcMain.handle('library:commonTagIds', (_event, payload: { groupId?: unknown }) =>
    withResult(async () => {
      if (typeof payload?.groupId !== 'string') {
        throw new Error('Некорректный идентификатор группы');
      }
      return applicationFor(requireDirectory()).commonTagIds(payload.groupId);
    }),
  );
};
