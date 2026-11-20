import { promises as fs } from 'node:fs';
import { basename, join } from 'node:path';

export type CopyResult = { status: 'copied'; fileRef: string } | { status: 'error'; error: Error };

export interface LibraryFileStore {
  copyToLibrary(sourceFile: string, libraryDirectory: string): Promise<CopyResult>;
  removeFromLibrary?(fileRef: string): Promise<void>;
}

export class NodeLibraryFileStore implements LibraryFileStore {
  async removeFromLibrary(fileRef: string): Promise<void> {
    await fs.rm(fileRef, { force: true });
  }

  async copyToLibrary(sourceFile: string, libraryDirectory: string): Promise<CopyResult> {
    const name = basename(sourceFile);
    const extensionIndex = name.lastIndexOf('.');
    const stem = extensionIndex > 0 ? name.slice(0, extensionIndex) : name;
    const extension = extensionIndex > 0 ? name.slice(extensionIndex) : '';
    try {
      // The directory is selected by the library owner at runtime.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      await fs.mkdir(libraryDirectory, { recursive: true });
      for (let suffix = 1; ; suffix += 1) {
        const candidate = join(
          libraryDirectory,
          suffix === 1 ? name : `${stem} (${suffix})${extension}`,
        );
        try {
          await fs.copyFile(sourceFile, candidate, 1);
          return { status: 'copied', fileRef: candidate };
        } catch (error) {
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
