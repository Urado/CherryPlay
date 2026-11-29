import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as esbuild from 'esbuild';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const entry = path.join(projectRoot, 'electron', 'ipc', 'library.ts');
const outfile = path.join(projectRoot, 'dist-electron', 'electron', 'ipc', 'library.js');

await esbuild
  .build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'esm',
    outfile,
    external: ['electron', 'ffmpeg-static'],
    sourcemap: false,
    minify: false,
    keepNames: true,
  })
  .catch(() => process.exit(1));

console.log('[bundle-library] library IPC written to', outfile);
