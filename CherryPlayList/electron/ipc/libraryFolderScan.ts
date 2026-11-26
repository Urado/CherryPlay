import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';

import { isAudioFile } from '../utils/fsHelpers.js';

export interface ScannedAudioFile {
  path: string;
  relativePath: string;
  contentHash: string;
}

export interface FolderScanResult {
  files: ScannedAudioFile[];
  errors: Array<{ path: string; error: string }>;
}

export interface ImportSource {
  kind: 'file' | 'folder';
  path: string;
}

export interface ScannedImportFile {
  path: string;
  contentHash: string;
  tagNames: string[];
}

export interface ImportSourceScanResult {
  files: ScannedImportFile[];
  errors: Array<{ path: string; error: string }>;
}

export const scanImportSources = async (
  sources: readonly ImportSource[],
  onProgress?: (progress: { processed: number; total: number; currentPath: string }) => void,
  signal?: AbortSignal,
): Promise<ImportSourceScanResult> => {
  const filesByPath = new Map<string, { path: string; tagNames: Set<string> }>();
  const errors: ImportSourceScanResult['errors'] = [];
  const pathKey = (path: string) => {
    const normalized = resolve(path).replace(/[\\/]+/g, '/');
    return process.platform === 'win32' ? normalized.toLocaleLowerCase() : normalized;
  };
  const addFile = (path: string, tagNames: readonly string[]) => {
    const key = pathKey(path);
    const existing = filesByPath.get(key) ?? { path: resolve(path), tagNames: new Set<string>() };
    for (const name of tagNames) {
      const normalizedName = name.trim().toLocaleLowerCase();
      if (
        normalizedName &&
        !Array.from(existing.tagNames).some((item) => item.toLocaleLowerCase() === normalizedName)
      ) {
        existing.tagNames.add(name.trim());
      }
    }
    filesByPath.set(key, existing);
  };
  const visit = async (directory: string, root: string): Promise<void> => {
    signal?.throwIfAborted();
    try {
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        signal?.throwIfAborted();
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
          await visit(path, root);
        } else if (entry.isFile() && isAudioFile(path)) {
          const relativePath = relative(root, path);
          const segments = relativePath.split(/[\\/]+/).filter(Boolean);
          addFile(path, [basename(resolve(root)), ...segments.slice(0, -1)]);
        }
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push({
        path: directory,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  for (const source of sources) {
    signal?.throwIfAborted();
    if (!isAbsolute(source.path)) throw new Error('Import source paths must be absolute');
    if (source.kind === 'folder') {
      await visit(source.path, source.path);
      continue;
    }
    if (!isAudioFile(source.path)) {
      errors.push({ path: source.path, error: 'Выберите аудиофайл поддерживаемого формата' });
      continue;
    }
    try {
      if (!(await fs.stat(source.path)).isFile()) {
        errors.push({ path: source.path, error: 'Путь не является файлом' });
        continue;
      }
      addFile(source.path, []);
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push({
        path: source.path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const candidates = [...filesByPath.values()];
  const files: ImportSourceScanResult['files'] = [];
  for (const [index, candidate] of candidates.entries()) {
    signal?.throwIfAborted();
    onProgress?.({
      processed: index,
      total: candidates.length,
      currentPath: candidate.path,
    });
    try {
      const contentHash = await new Promise<string>((resolveHash, reject) => {
        const hash = createHash('sha256');
        createReadStream(candidate.path, { signal })
          .on('data', (chunk) => hash.update(chunk))
          .on('error', reject)
          .on('end', () => resolveHash(hash.digest('hex')));
      });
      files.push({
        path: candidate.path,
        contentHash,
        tagNames: [...candidate.tagNames],
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push({
        path: candidate.path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    onProgress?.({
      processed: index + 1,
      total: candidates.length,
      currentPath: candidate.path,
    });
  }
  return { files, errors };
};

export const scanFolderForAudio = async (
  root: string,
  onProgress?: (progress: { processed: number; total: number; currentPath: string }) => void,
  signal?: AbortSignal,
): Promise<FolderScanResult> => {
  const files: ScannedAudioFile[] = [];
  const errors: FolderScanResult['errors'] = [];
  const paths: Array<{ path: string; relativePath: string }> = [];
  const visit = async (directory: string): Promise<void> => {
    signal?.throwIfAborted();
    try {
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        signal?.throwIfAborted();
        const path = join(directory, entry.name);
        if (entry.isDirectory()) await visit(path);
        else if (entry.isFile() && isAudioFile(path))
          paths.push({ path, relativePath: relative(root, path) });
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push({
        path: directory,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
  await visit(root);
  for (const [index, file] of paths.entries()) {
    signal?.throwIfAborted();
    onProgress?.({ processed: index, total: paths.length, currentPath: file.relativePath });
    signal?.throwIfAborted();
    try {
      const contentHash = await new Promise<string>((resolve, reject) => {
        const hash = createHash('sha256');
        createReadStream(file.path, { signal })
          .on('data', (chunk) => hash.update(chunk))
          .on('error', reject)
          .on('end', () => resolve(hash.digest('hex')));
      });
      files.push({ ...file, contentHash });
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push({
        path: file.path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    onProgress?.({ processed: index + 1, total: paths.length, currentPath: file.relativePath });
  }
  return { files, errors };
};
