import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, promises as fs } from 'node:fs';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

import type { CopyResult, LibraryFileStore } from './contracts';

export class NodeLibraryFileStore implements LibraryFileStore {
  async contentHash(sourceFile: string, signal?: AbortSignal): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = createHash('sha256');
      createReadStream(sourceFile, { signal })
        .on('data', (chunk) => hash.update(chunk))
        .on('error', reject)
        .on('end', () => resolve(hash.digest('hex')));
    });
  }

  async fileSize(sourceFile: string, signal?: AbortSignal): Promise<number> {
    signal?.throwIfAborted();
    const file = await fs.stat(sourceFile);
    signal?.throwIfAborted();
    return file.size;
  }

  async removeFromLibrary(fileRef: string): Promise<void> {
    await fs.rm(fileRef, { force: true });
  }

  async copyToLibrary(
    sourceFile: string,
    libraryDirectory: string,
    signal?: AbortSignal,
  ): Promise<CopyResult> {
    const name = basename(sourceFile);
    const extensionIndex = name.lastIndexOf('.');
    const stem = extensionIndex > 0 ? name.slice(0, extensionIndex) : name;
    const extension = extensionIndex > 0 ? name.slice(extensionIndex) : '';
    try {
      await fs.mkdir(libraryDirectory, { recursive: true });
      for (let suffix = 1; ; suffix += 1) {
        const candidate = join(
          libraryDirectory,
          suffix === 1 ? name : `${stem} (${suffix})${extension}`,
        );
        const temporary = join(libraryDirectory, `.${randomUUID()}.importing`);
        try {
          signal?.throwIfAborted();
          await pipeline(
            createReadStream(sourceFile, { signal }),
            createWriteStream(temporary, { flags: 'wx' }),
            { signal },
          );
          signal?.throwIfAborted();
          await fs.link(temporary, candidate);
          await fs.rm(temporary, { force: true });
          return { status: 'copied', fileRef: candidate };
        } catch (error) {
          await fs.rm(temporary, { force: true }).catch(() => undefined);
          if (signal?.aborted) throw error;
          if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'EEXIST'
          )
            continue;
          throw error;
        }
      }
    } catch (error) {
      return { status: 'error', error: error instanceof Error ? error : new Error(String(error)) };
    }
  }
}
