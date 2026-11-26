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
import { isAudioFile } from '../utils/fsHelpers.js';

import { scanFolderForAudio, scanImportSources } from './libraryFolderScan.js';

let selectedDirectory: string | undefined;
let operationQueue: Promise<void> = Promise.resolve();
const folderImportJobs = new Map<string, { controller: AbortController; committing: boolean }>();
const scanJobs = new Map<string, { controller: AbortController }>();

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
      !['new-track', 'attach-path', 'changed-path'].includes(track.kind) ||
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
      selectedDirectory = directory;
      return {
        status: created.status,
        catalogRef: catalogRefFor(directory),
        snapshot: await snapshotFor(directory),
      };
    }),
  );

  ipcMain.handle('library:getSnapshot', () =>
    withResult(async () => snapshotFor(requireDirectory())),
  );

  ipcMain.handle('library:previewScan', (event, payload: { jobId?: unknown }) =>
    withResult(async () => {
      const directory = requireDirectory();
      if (typeof payload?.jobId !== 'string' || !payload.jobId)
        throw new Error('Некорректный идентификатор сканирования');
      return withScanJob(payload.jobId, async (signal) => {
        const { files, errors } = await scanFolderForAudio(
          directory,
          (progress) =>
            event.sender.send('library:scanProgress', { ...progress, jobId: payload.jobId }),
          signal,
        );
        const plan = await applicationFor(directory).previewLibraryScan(files);
        const playablePathsByFileRef = Object.fromEntries(
          files.map((file) => [file.relativePath.split('\\').join('/'), file.path]),
        );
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
    (event, payload: { sources?: unknown; sharedTagNames?: unknown; jobId?: unknown }) =>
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
          const matches = await applicationFor(requireDirectory()).previewImportMatches(plan, signal);
          const matchesByContentHash = Object.fromEntries(
            plan.tracks.flatMap((track, index) => {
              const match = matches[index];
              return match ? [[track.contentHash, match]] : [];
            }),
          );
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
