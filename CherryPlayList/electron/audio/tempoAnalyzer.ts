import { execFile } from 'node:child_process';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';

import { app } from 'electron';

import { isTimeSignature } from '../../Domains/Library';

import { resolveFfmpegPath } from './loudnessScanner.js';

export type TempoCandidate = { bpm: number; timeSignature: string; tpm?: number };

const execFileAsync = promisify(execFile);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

export const parseTempoAnalysis = (output: string): TempoCandidate[] => {
  let value: unknown;
  try {
    value = JSON.parse(output);
  } catch {
    throw new Error('Анализатор вернул некорректный ответ');
  }
  if (
    !isRecord(value) ||
    !['ok', 'indeterminate', 'empty_excerpt'].includes(String(value.status)) ||
    !isUnknownArray(value.primary) ||
    !isUnknownArray(value.reserves)
  )
    throw new Error('Анализатор вернул некорректный ответ');
  const candidates: TempoCandidate[] = [];
  for (const item of [...value.primary, ...value.reserves]) {
    if (
      !isRecord(item) ||
      typeof item.bpm !== 'number' ||
      !Number.isFinite(item.bpm) ||
      item.bpm <= 0 ||
      !isTimeSignature(item.meter)
    )
      throw new Error('Анализатор вернул некорректный ответ');
    const tpm =
      typeof item.bar_seconds === 'number' &&
      Number.isFinite(item.bar_seconds) &&
      item.bar_seconds > 0
        ? Math.round(60 / item.bar_seconds)
        : undefined;
    candidates.push({
      bpm: item.bpm,
      timeSignature: item.meter,
      ...(tpm !== undefined && Number.isSafeInteger(tpm) && tpm > 0 ? { tpm } : {}),
    });
  }
  if ((value.status === 'ok') !== candidates.length > 0)
    throw new Error('Анализатор вернул некорректный ответ');
  return candidates;
};

export const analyzeTempo = async (
  filePath: string,
  signal?: AbortSignal,
): Promise<TempoCandidate[]> => {
  const override = process.env.CHERRYPLAY_MUSICMODELL_PATH;
  if (override && !isAbsolute(override))
    throw new Error('Укажите абсолютный путь к musicmodell в CHERRYPLAY_MUSICMODELL_PATH');
  if (!override && process.platform !== 'win32')
    throw new Error('Встроенный анализатор доступен только в Windows');
  const executable =
    override ||
    join(
      app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'),
      'musicmodell',
      'musicmodell.exe',
    );
  const ffmpeg = resolveFfmpegPath();
  if (!ffmpeg) throw new Error('FFmpeg недоступен для анализа');
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [dirname(ffmpeg), env[pathKey] ?? ''].join(delimiter);
  try {
    const { stdout } = await execFileAsync(executable, [filePath, '--top', '5'], {
      env,
      timeout: 180_000,
      signal,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    });
    return parseTempoAnalysis(stdout);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Не удалось определить BPM и размер: ${detail}`);
  }
};
