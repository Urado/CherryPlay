import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';
import { join, relative } from 'node:path';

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
