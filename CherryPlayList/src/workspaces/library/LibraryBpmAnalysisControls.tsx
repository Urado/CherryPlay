import { Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { ipcService } from '@shared/services/ipcService';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useSettingsStore } from '../../shared/stores/settingsStore';

import { LibraryBpmAnalysisResults } from './LibraryBpmAnalysisResults';
import { useLibraryStore } from './libraryDomainStore';
import './LibraryBpmAnalysisControls.css';

interface Props {
  disabled?: boolean;
  workspaceId?: WorkspaceId;
  onBusyChange?: (busy: boolean) => void;
}

interface AnalysisProgress {
  completed: number;
  total: number;
  path: string;
}

export const LibraryBpmAnalysisControls: React.FC<Props> = ({
  disabled = false,
  workspaceId = 'library-workflow',
  onBusyChange,
}) => {
  const autoAnalyzeBpm = useSettingsStore((state) => state.libraryAutoAnalyzeBpm);
  const setAutoAnalyzeBpm = useSettingsStore((state) => state.setLibraryAutoAnalyzeBpm);
  const { analyzeMissingBpm, cancelBpmAnalysis } = useLibraryStore();
  const missingBpmCount = useLibraryStore(
    (state) => state.snapshot.tracks.filter((track) => track.bpm == null).length,
  );
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress>({ completed: 0, total: 0, path: '' });
  const [summary, setSummary] = useState<string | null>(null);
  const [resultTrackIds, setResultTrackIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Array<{ path: string; error: string }>>([]);
  const activeJobId = useRef<string | null>(null);

  useEffect(
    () =>
      ipcService.on('library:bpmAnalysisProgress', (value) => {
        if (!value || typeof value !== 'object') return;
        const update = value as {
          jobId?: unknown;
          completed?: unknown;
          total?: unknown;
          path?: unknown;
        };
        if (
          update.jobId !== activeJobId.current ||
          typeof update.completed !== 'number' ||
          typeof update.total !== 'number'
        )
          return;
        setProgress({
          completed: update.completed,
          total: update.total,
          path: typeof update.path === 'string' ? update.path : '',
        });
      }),
    [],
  );

  const startAnalysis = useCallback(async () => {
    if (running || disabled) return;
    const jobId = crypto.randomUUID();
    const missingIds = new Set(
      useLibraryStore
        .getState()
        .snapshot.tracks.filter((track) => track.bpm == null)
        .map((track) => track.id),
    );
    activeJobId.current = jobId;
    setRunning(true);
    onBusyChange?.(true);
    setSummary(null);
    setResultTrackIds([]);
    setErrors([]);
    setProgress({ completed: 0, total: 0, path: '' });
    try {
      const result = await analyzeMissingBpm(jobId);
      setResultTrackIds(
        useLibraryStore
          .getState()
          .tracks.filter((track) => missingIds.has(track.id) && track.bpm !== undefined)
          .map((track) => track.id),
      );
      const analyzedSummary = `${result.analyzed} ${trackWord(result.analyzed)} ${analyzedVerb(result.analyzed)}`;
      setSummary(`${result.cancelled ? 'Остановлено. ' : ''}${analyzedSummary}`);
      setErrors(result.errors.map(({ path, error }) => ({ path, error })));
    } catch (error) {
      setSummary(error instanceof Error ? error.message : String(error));
    } finally {
      if (activeJobId.current === jobId) activeJobId.current = null;
      setRunning(false);
      onBusyChange?.(false);
    }
  }, [analyzeMissingBpm, disabled, onBusyChange, running]);

  const cancelAnalysis = async () => {
    const jobId = activeJobId.current;
    if (!jobId) return;
    try {
      await cancelBpmAnalysis(jobId);
    } catch (error) {
      setSummary(
        `Не удалось отменить анализ: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  return (
    <div className="library-bpm-analysis">
      <label className="library-bpm-analysis__preference">
        <input
          type="checkbox"
          checked={autoAnalyzeBpm}
          disabled={running}
          onChange={(event) => setAutoAnalyzeBpm(event.currentTarget.checked)}
        />
        <span>Автоматически определять BPM</span>
      </label>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled || running || missingBpmCount === 0}
        onClick={() => void startAnalysis()}
      >
        Определить BPM для треков без BPM
      </Button>
      {running && (
        <div className="library-bpm-analysis__progress">
          <progress
            aria-label="Прогресс определения BPM"
            value={progress.completed}
            max={Math.max(progress.total, 1)}
          />
          <span>
            {progress.total
              ? `Обработано ${progress.completed} из ${progress.total}`
              : 'Подсчёт треков…'}
          </span>
          {progress.path && <span>{progress.path}</span>}
          <Button variant="secondary" size="sm" onClick={() => void cancelAnalysis()}>
            Отменить определение BPM
          </Button>
        </div>
      )}
      {summary && <p role="status">{summary}</p>}
      {resultTrackIds.length > 0 && (
        <LibraryBpmAnalysisResults trackIds={resultTrackIds} workspaceId={workspaceId} />
      )}
      {errors.length > 0 && (
        <ul className="library-bpm-analysis__errors" aria-label="Ошибки определения BPM">
          {errors.map(({ path, error }, index) => (
            <li key={`${path}-${index}`}>
              {path}: {error}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const trackWord = (count: number): string => {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'треков';
  if (lastDigit === 1) return 'трек';
  if (lastDigit >= 2 && lastDigit <= 4) return 'трека';
  return 'треков';
};

const analyzedVerb = (count: number): string => (count === 1 ? 'обработан' : 'обработано');
