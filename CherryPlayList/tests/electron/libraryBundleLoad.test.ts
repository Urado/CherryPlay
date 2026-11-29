/** @jest-environment node */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const projectRoot = resolve(__dirname, '../..');

test('the built library module loads its dependencies in an ESM process', () => {
  const directory = mkdtempSync(join(tmpdir(), 'cherryplay-library-load-'));
  const loader = join(directory, 'loader.mjs');
  try {
    writeFileSync(
      loader,
      `export async function resolve(specifier, context, nextResolve) {
        if (specifier === 'electron') return {
          url: 'data:text/javascript,export const app = {}; export const BrowserWindow = {}; export const dialog = {}; export const ipcMain = {};',
          shortCircuit: true,
        };
        return nextResolve(specifier, context);
      }`,
    );
    execFileSync(process.execPath, [join(projectRoot, 'scripts/bundle-library.mjs')]);
    const moduleUrl = pathToFileURL(
      join(projectRoot, 'dist-electron/electron/ipc/library.js'),
    ).href;
    expect(() =>
      execFileSync(process.execPath, [
        '--no-warnings',
        '--experimental-loader',
        pathToFileURL(loader).href,
        '--input-type=module',
        '-e',
        `await import(${JSON.stringify(moduleUrl)})`,
      ]),
    ).not.toThrow();
  } finally {
    unlinkSync(loader);
    rmdirSync(directory);
  }
}, 15000);
