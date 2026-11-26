import { Button } from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { ipcService } from '@shared/services/ipcService';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';
import type {
  LibraryWorkflowMode,
  LibraryWorkflowWindowControls,
} from '../../app/components/LibraryWorkflowWindowHost';

import { useLibraryStore } from './libraryDomainStore';
import { LibraryFolderImport } from './LibraryFolderImport';
import { LibraryScanReview } from './LibraryScanReview';

interface Props {
  mode: LibraryWorkflowMode | null;
  workspaceId: WorkspaceId | null;
  controls: LibraryWorkflowWindowControls;
}

interface Progress {
  processed: number;
  total: number;
  currentPath: string;
}

export const LibraryWorkflowContent: React.FC<Props> = ({ mode, workspaceId, controls }) => {
  const { onModeLockChange: notifyModeLockChange } = controls;
  const {
    ready,
    snapshot,
    tagTypesByName,
    previewScan,
    applyScan,
    cancelScan,
    chooseCatalog,
    refresh,
    busy,
    workflowLocked,
    setWorkflowLocked,
  } = useLibraryStore();
  const tagNamesById = new Map(snapshot.tags.map((tag) => [tag.id, tag.name]));
  const existingTagsByTrackId = Object.fromEntries(
    snapshot.tracks.map((track) => [
      track.id,
      track.tagIds.flatMap((tagId) => {
        const tagName = tagNamesById.get(tagId);
        return tagName ? [tagName] : [];
      }),
    ]),
  );
  const existingImportTracks = snapshot.tracks.map((track) => ({
    id: track.id,
    sourceRef: track.sourceRef,
    sourceRefs: track.sourceRefs ?? [],
    tags: existingTagsByTrackId[track.id] ?? [],
  }));
  const [scanPreview, setScanPreview] = useState<Awaited<ReturnType<typeof previewScan>> | null>(
    null,
  );
  const [scanning, setScanning] = useState(false);
  const [applyingScan, setApplyingScan] = useState(false);
  const [scanProgress, setScanProgress] = useState<Progress>({
    processed: 0,
    total: 0,
    currentPath: '',
  });
  const [scanError, setScanError] = useState<string | null>(null);
  const activeScanJobId = useRef<string | null>(null);
  const activeScanTask = useRef<Promise<unknown> | null>(null);
  const startedScanMode = useRef(false);
  useEffect(
    () =>
      ipcService.on('library:scanProgress', (value) => {
        if (!value || typeof value !== 'object') return;
        const update = value as {
          jobId?: unknown;
          processed?: unknown;
          total?: unknown;
          currentPath?: unknown;
        };
        if (
          update.jobId !== activeScanJobId.current ||
          typeof update.processed !== 'number' ||
          typeof update.total !== 'number'
        )
          return;
        setScanProgress({
          processed: update.processed,
          total: update.total,
          currentPath: typeof update.currentPath === 'string' ? update.currentPath : '',
        });
      }),
    [],
  );

  const startScan = useCallback(
    async (newlyCreated = false) => {
      if ((!ready && !newlyCreated) || scanning || busy) return;
      const jobId = crypto.randomUUID();
      activeScanJobId.current = jobId;
      setWorkflowLocked(true);
      controls.onModeLockChange(true);
      setScanError(null);
      setScanPreview(null);
      setScanProgress({ processed: 0, total: 0, currentPath: '' });
      setScanning(true);
      const task = previewScan(jobId);
      activeScanTask.current = task;
      try {
        setScanPreview(await task);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!/cancel|abort|отмен/i.test(message)) setScanError(message);
        activeScanJobId.current = null;
        setWorkflowLocked(false);
        controls.onModeLockChange(false);
      } finally {
        activeScanTask.current = null;
        setScanning(false);
      }
    },
    [busy, controls, previewScan, ready, scanning, setWorkflowLocked],
  );

  useEffect(() => {
    if (mode !== 'scan') {
      startedScanMode.current = false;
      return;
    }
    if (ready && !startedScanMode.current && !scanPreview && !scanning) {
      startedScanMode.current = true;
      void startScan();
    }
  }, [mode, ready, scanPreview, scanning, startScan]);

  const cancelActiveScan = async () => {
    const jobId = activeScanJobId.current;
    if (!jobId) return;
    try {
      await cancelScan(jobId);
      await activeScanTask.current?.catch(() => undefined);
      activeScanJobId.current = null;
      setScanPreview(null);
      setScanError(null);
      setWorkflowLocked(false);
      controls.onModeLockChange(false);
      controls.onReturnToIdle();
    } catch (error) {
      setScanError(error instanceof Error ? error.message : String(error));
    }
  };

  const applyScanPlan = async (plan: LibraryScanPlan) => {
    const jobId = activeScanJobId.current;
    if (!jobId) return;
    setApplyingScan(true);
    try {
      await applyScan(plan, jobId);
      setScanPreview(null);
      activeScanJobId.current = null;
      setScanError(null);
      setWorkflowLocked(false);
      controls.onModeLockChange(false);
      controls.onReturnToIdle();
    } catch (error) {
      setScanError(error instanceof Error ? error.message : String(error));
    } finally {
      setApplyingScan(false);
    }
  };

  const closeScanReview = () => {
    setScanPreview(null);
    setScanError(null);
    activeScanJobId.current = null;
    setWorkflowLocked(false);
    controls.onModeLockChange(false);
    controls.onReturnToIdle();
  };

  const chooseLibrary = async () => {
    try {
      const status = await chooseCatalog();
      if (status) {
        if (mode === 'scan') void startScan(true);
        else if (status === 'created' || mode === 'import-folder') controls.onOpenMode('scan');
      }
    } catch (error) {
      setScanError(error instanceof Error ? error.message : String(error));
    }
  };

  const openMode = (nextMode: LibraryWorkflowMode) => {
    controls.onOpenMode(nextMode);
  };

  const onModeLockChange = useCallback(
    (locked: boolean) => {
      setWorkflowLocked(locked);
      notifyModeLockChange(locked);
    },
    [notifyModeLockChange, setWorkflowLocked],
  );

  if (mode === 'import-folder' || (mode === null && ready)) {
    if (!ready) {
      return (
        <section className="library-workflow-idle" aria-label="Импорт папки библиотеки">
          <p>Сначала выберите библиотеку, в которую нужно импортировать папку.</p>
          <Button variant="primary" size="sm" onClick={() => void chooseLibrary()}>
            Открыть библиотеку
          </Button>
          {scanError && <p role="alert">{scanError}</p>}
        </section>
      );
    }
    return (
      <LibraryFolderImport
        disabled={!ready || busy || workflowLocked}
        onComplete={refresh}
        existingTagTypes={tagTypesByName}
        existingTracks={existingImportTracks}
        open
        workspaceId={workspaceId ?? 'library-workflow'}
        onCloseWorkflow={controls.onReturnToIdle}
        onModeLockChange={onModeLockChange}
        onRescanLibrary={() => openMode('scan')}
        onChooseLibrary={() => void chooseLibrary()}
      />
    );
  }

  if (mode === 'scan') {
    if (!ready) {
      return (
        <section className="library-workflow-idle" aria-label="Сканирование библиотеки">
          <p>Выберите папку библиотеки, чтобы начать сканирование.</p>
          <Button variant="primary" size="sm" onClick={() => void chooseLibrary()}>
            Открыть библиотеку
          </Button>
          {scanError && <p role="alert">{scanError}</p>}
        </section>
      );
    }

    return (
      <LibraryScanReview
        active
        preview={scanPreview}
        scanning={scanning}
        applying={applyingScan}
        progress={scanProgress}
        error={scanError}
        workspaceId={workspaceId ?? 'library-workflow'}
        tagTypesByName={tagTypesByName}
        existingTagsByTrackId={existingTagsByTrackId}
        onCancelScan={() => void cancelActiveScan()}
        onClose={closeScanReview}
        onRescan={() => void startScan()}
        onApply={(plan) => void applyScanPlan(plan)}
      />
    );
  }

  return (
    <section className="library-workflow-idle" aria-label="Операции библиотеки">
      <p>Выберите действие для медиатеки.</p>
      <div className="library-workflow-idle__actions">
        <Button variant="secondary" size="sm" disabled={!ready} onClick={() => openMode('scan')}>
          Пересканировать библиотеку
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!ready}
          onClick={() => openMode('import-folder')}
        >
          Импортировать папку
        </Button>
        {!ready && (
          <Button variant="primary" size="sm" onClick={() => void chooseLibrary()}>
            Открыть библиотеку
          </Button>
        )}
      </div>
      {scanError && <p role="alert">{scanError}</p>}
    </section>
  );
};
