import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildImportPlan } from '../../Domains/Library/folderImportPlan';
import { scanImportSources } from '../../electron/ipc/libraryFolderScan';

const createWave = (samples: number[]): Buffer => {
  const sampleBytes = Buffer.from(samples);
  const wave = Buffer.alloc(44 + sampleBytes.length);
  wave.write('RIFF', 0);
  wave.writeUInt32LE(36 + sampleBytes.length, 4);
  wave.write('WAVE', 8);
  wave.write('fmt ', 12);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(8000, 28);
  wave.writeUInt16LE(1, 32);
  wave.writeUInt16LE(8, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(sampleBytes.length, 40);
  sampleBytes.copy(wave, 44);
  return wave;
};

describe('unified import source scanning', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'cherryplay-import-scan-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  test('deduplicates file and folder overlap, hashes real audio, and keeps source-specific tags', async () => {
    const folderRoot = join(tempRoot, 'Mix');
    const otherFolderRoot = join(tempRoot, 'OtherRoot');
    const tangoDirectory = join(folderRoot, 'Tango');
    const otherDirectory = join(otherFolderRoot, 'Other');
    const looseDirectory = join(tempRoot, 'Loose');
    await Promise.all([
      mkdir(tangoDirectory, { recursive: true }),
      mkdir(otherDirectory, { recursive: true }),
      mkdir(looseDirectory, { recursive: true }),
    ]);

    const insideFolder = join(tangoDirectory, 'covered.wav');
    const sameAudioOtherPath = join(otherDirectory, 'duplicate.wav');
    const looseFile = join(looseDirectory, 'loose.wav');
    await Promise.all([
      writeFile(insideFolder, createWave([0, 32, 128, 224, 255])),
      writeFile(sameAudioOtherPath, createWave([0, 32, 128, 224, 255])),
      writeFile(looseFile, createWave([255, 224, 128, 32, 0])),
    ]);

    const scanned = await scanImportSources([
      { kind: 'file', path: insideFolder },
      { kind: 'folder', path: folderRoot },
      { kind: 'folder', path: otherFolderRoot },
      { kind: 'file', path: looseFile },
    ]);
    expect(scanned.errors).toEqual([]);
    expect(scanned.files).toHaveLength(3);

    const firstFile = scanned.files.find((file) => file.path === insideFolder);
    const duplicateFile = scanned.files.find((file) => file.path === sameAudioOtherPath);
    const standaloneFile = scanned.files.find((file) => file.path === looseFile);

    expect(firstFile?.tagNames).toEqual(['Mix', 'Tango']);
    expect(duplicateFile?.tagNames).toEqual(['OtherRoot', 'Other']);
    expect(standaloneFile?.tagNames).toEqual([]);
    expect(firstFile?.contentHash).toBe(duplicateFile?.contentHash);
    expect(firstFile?.contentHash).not.toBe(standaloneFile?.contentHash);

    const plan = buildImportPlan(scanned.files);
    expect(plan.tracks).toHaveLength(2);
    expect(plan.tracks).toContainEqual({
      contentHash: firstFile?.contentHash,
      sourcePaths: [insideFolder, sameAudioOtherPath],
      tagNames: ['Mix', 'Tango', 'OtherRoot', 'Other'],
    });
    expect(plan.tracks).toContainEqual({
      contentHash: standaloneFile?.contentHash,
      sourcePaths: [looseFile],
      tagNames: [],
    });
  });
});
