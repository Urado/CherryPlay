import {
  Button,
  Disclosure,
  FormInput,
  FormSelect,
  IconButton,
  PlaybackControlButton,
} from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import CloseIcon from '@mui/icons-material/Close';
import { Chip } from '@shared/components';
import { usePlaybackPreview } from '@shared/hooks';
import { formatDuration } from '@shared/utils/durationUtils';
import React, { useEffect, useRef, useState } from 'react';

import { tapTempo } from '../../../Domains/Library';
import { useOptionalLibraryWorkflowWindow } from '../../app/components/LibraryWorkflowWindowHost';

import { getLibraryTagType } from './libraryData';
import { useLibraryStore } from './libraryDomainStore';
import { LibraryTagSet } from './LibraryTagSet';
import { LibraryTrackRow } from './LibraryTrackRow';

interface LibraryTrackGroupViewProps {
  workspaceId: WorkspaceId;
  zoneId: string;
}

const signatures = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8'];

export const LibraryTrackGroupView: React.FC<LibraryTrackGroupViewProps> = ({ workspaceId }) => {
  const {
    tracks,
    snapshot,
    selectedTrackId,
    selectTrack,
    availableTags,
    tagTypesByName,
    groupTagsByGroupId,
    analyzeTempo,
    setBpm,
    setTpm,
    setTimeSignature,
    assignTag,
    removeTag,
    createTag,
    assignGroupTag,
    removeGroupTag,
    createGroupTag,
    workflowLocked,
    error,
  } = useLibraryStore();
  const workflowWindow = useOptionalLibraryWorkflowWindow();
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);
  const suggestedBpm = tapTempo(tapTimestamps);
  const [tempoCandidates, setTempoCandidates] = useState<
    Array<{ bpm: number; timeSignature: string; tpm?: number }> | undefined
  >();
  const [analyzing, setAnalyzing] = useState(false);
  const [applyingTempo, setApplyingTempo] = useState(false);
  const [analysisMessage, setAnalysisMessage] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const analysisSequence = useRef(0);
  const tapButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    analysisSequence.current += 1;
    setTapTimestamps([]);
    setTempoCandidates(undefined);
    setAnalyzing(false);
    setApplyingTempo(false);
    setAnalysisMessage(null);
    setAnalysisError(null);
  }, [selectedTrackId]);
  const track = tracks.find((item) => item.id === selectedTrackId);
  const group = snapshot.groups.find((item) => item.trackIds.includes(selectedTrackId ?? ''));
  const groupTracks = group ? tracks.filter((item) => group.trackIds.includes(item.id)) : [];
  const sharedTags = group ? (groupTagsByGroupId[group.id] ?? []) : (track?.tags ?? []);
  const { activeTrackId, playerStatus, startPlayback, pausePlayback } = usePlaybackPreview({
    workspaceId,
  });

  if (!track)
    return (
      <div
        className="library-track-group__empty"
        role="status"
        aria-label={
          tracks.length === 0
            ? 'Добавьте записи в библиотеку, чтобы увидеть сведения о треке'
            : 'Выберите трек в библиотеке'
        }
      >
        {tracks.length === 0
          ? 'Добавьте записи в библиотеку, чтобы увидеть сведения о треке'
          : 'Выберите трек в библиотеке'}
      </div>
    );
  const toggleSharedTag = (tag: string) => {
    if (group) {
      void (
        sharedTags.includes(tag) ? removeGroupTag(group.id, tag) : assignGroupTag(group.id, tag)
      ).catch(() => undefined);
    } else {
      void (track.tags.includes(tag) ? removeTag(track.id, tag) : assignTag(track.id, tag)).catch(
        () => undefined,
      );
    }
  };
  const play = (item: typeof track) =>
    startPlayback({
      id: item.id,
      path: item.audioFilePath ?? '',
      name: item.title,
      duration: item.durationSeconds,
    });

  return (
    <div className="library-track-group">
      <div className="library-track-group__content">
        <section className="library-track-details" aria-label="Параметры трека">
          {workflowLocked && (
            <div className="library-track-details__lock-notice" role="status">
              <p>Редактирование недоступно до завершения операции.</p>
              {workflowWindow && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => workflowWindow.openLibraryWorkflow(null, workspaceId)}
                >
                  Перейти к операции
                </Button>
              )}
            </div>
          )}
          <header className="library-track-details__header">
            <PlaybackControlButton
              className="library-track-details__play"
              control={activeTrackId === track.id && playerStatus === 'playing' ? 'pause' : 'play'}
              size="sm"
              disabled={!track.audioFilePath}
              aria-label={
                !track.audioFilePath
                  ? 'Предпрослушивание недоступно'
                  : activeTrackId === track.id && playerStatus === 'playing'
                    ? 'Пауза'
                    : 'Предпрослушать'
              }
              title={
                !track.audioFilePath
                  ? 'Аудиофайл не подключён к записи'
                  : activeTrackId === track.id && playerStatus === 'playing'
                    ? 'Пауза'
                    : 'Предпрослушать'
              }
              onClick={() => {
                if (activeTrackId === track.id && playerStatus === 'playing') pausePlayback();
                else void play(track);
              }}
            />
            <div className="library-track-details__identity">
              <span className="library-track-details__eyebrow">Трек</span>
              <h2 title={track.title}>{track.title}</h2>
              {track.artist && <p>{track.artist}</p>}
            </div>
          </header>
          <section className="library-track-details__section" aria-label="Темп и размер">
            <div className="library-track-details__tempo-fields">
              <FormInput
                id={'library-track-bpm-' + track.id}
                className="library-track-details__bpm-input"
                label="BPM"
                type="number"
                min={1}
                value={track.bpm ?? ''}
                disabled={workflowLocked}
                onChange={(event) => {
                  const bpm = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(bpm) && bpm > 0)
                    void setBpm(track.id, bpm).catch(() => undefined);
                }}
              />
              <FormSelect
                id={'library-track-size-' + track.id}
                className="library-track-details__time-signature"
                label="Размер"
                value={track.timeSignature ?? ''}
                disabled={workflowLocked}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value) void setTimeSignature(track.id, value).catch(() => undefined);
                }}
              >
                <option value="" disabled>
                  Не указан
                </option>
                {signatures.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
                {track.timeSignature && !signatures.includes(track.timeSignature) && (
                  <option value={track.timeSignature}>{track.timeSignature}</option>
                )}
              </FormSelect>
              <FormInput
                id={'library-track-tpm-' + track.id}
                className="library-track-details__tpm-input"
                label="TPM"
                value={track.tpm === undefined ? '' : Math.round(track.tpm)}
                placeholder="—"
                title="Тактов в минуту по результату анализа"
                readOnly
              />
            </div>
            <div className="library-track-details__bpm-actions">
              <Button
                variant="secondary"
                size="sm"
                disabled={workflowLocked || analyzing || applyingTempo || !track.audioFilePath}
                onClick={() => {
                  const sequence = ++analysisSequence.current;
                  setAnalyzing(true);
                  setTempoCandidates([]);
                  setAnalysisMessage(null);
                  setAnalysisError(null);
                  void analyzeTempo(track.id)
                    .then((candidates) => {
                      if (sequence !== analysisSequence.current) return;
                      setTempoCandidates(candidates.slice(0, 5));
                      if (!candidates.length)
                        setAnalysisMessage('Не удалось определить BPM и размер');
                    })
                    .catch((reason: unknown) => {
                      if (sequence === analysisSequence.current)
                        setAnalysisError(reason instanceof Error ? reason.message : String(reason));
                    })
                    .finally(() => {
                      if (sequence === analysisSequence.current) setAnalyzing(false);
                    });
                }}
              >
                {analyzing ? 'Определение…' : 'Определить BPM и размер'}
              </Button>
            </div>
            <div className="library-track-details__bpm-tap-actions">
              <Button
                variant="secondary"
                size="sm"
                disabled={workflowLocked}
                ref={tapButtonRef}
                onClick={() => {
                  const now = performance.now();
                  setTapTimestamps((timestamps) => [...timestamps, now].slice(-7));
                }}
              >
                Настучать BPM
              </Button>
              {tapTimestamps.length > 0 && (
                <div className="library-track-details__bpm-option--tap">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={workflowLocked || suggestedBpm === undefined}
                    aria-label={
                      suggestedBpm === undefined ? undefined : 'Применить BPM ' + suggestedBpm
                    }
                    onClick={() => {
                      if (suggestedBpm === undefined) return;
                      void setBpm(track.id, suggestedBpm)
                        .then(() =>
                          setTapTimestamps((timestamps) =>
                            timestamps === tapTimestamps ? [] : timestamps,
                          ),
                        )
                        .catch(() => undefined);
                    }}
                  >
                    Тап · {suggestedBpm ?? '—'} BPM
                  </Button>
                  <IconButton
                    icon={<CloseIcon fontSize="inherit" />}
                    variant="secondary"
                    size="sm"
                    disabled={workflowLocked}
                    aria-label="Сбросить настукивание BPM"
                    title="Сбросить настукивание BPM"
                    onClick={() => {
                      setTapTimestamps([]);
                      tapButtonRef.current?.focus();
                    }}
                  />
                </div>
              )}
            </div>
            <div
              className="library-track-details__bpm-options"
              role="group"
              aria-label="Варианты BPM"
            >
              {track.bpm !== undefined && (
                <span className="library-track-details__bpm-option--current" aria-current="true">
                  <span>Сохранено</span>
                  <strong>{track.bpm}</strong>
                  <span>{track.timeSignature ?? '—'}</span>
                  {track.tpm !== undefined && <span>{Math.round(track.tpm)} TPM</span>}
                </span>
              )}
              {(tempoCandidates ?? track.tempoCandidates ?? []).map((candidate, index) => (
                <Button
                  key={`${candidate.bpm}-${candidate.timeSignature}-${index}`}
                  variant={track.bpm === undefined && index === 0 ? 'primary' : 'secondary'}
                  size="sm"
                  disabled={workflowLocked || applyingTempo}
                  onClick={() => {
                    const sequence = analysisSequence.current;
                    setApplyingTempo(true);
                    setAnalysisError(null);
                    void Promise.all([
                      setBpm(track.id, Math.round(candidate.bpm)),
                      setTimeSignature(track.id, candidate.timeSignature),
                      ...(candidate.tpm !== undefined
                        ? [setTpm(track.id, Math.round(candidate.tpm))]
                        : []),
                    ])
                      .then(() => {
                        if (sequence === analysisSequence.current) setTempoCandidates([]);
                      })
                      .catch((reason: unknown) => {
                        if (sequence === analysisSequence.current)
                          setAnalysisError(
                            reason instanceof Error ? reason.message : String(reason),
                          );
                      })
                      .finally(() => {
                        if (sequence === analysisSequence.current) setApplyingTempo(false);
                      });
                  }}
                >
                  {index === 0 &&
                    (track.bpm === undefined ? (
                      'Основной · '
                    ) : (
                      <>
                        <span>Рекомендация</span> ·{' '}
                      </>
                    ))}
                  {Math.round(candidate.bpm)} BPM · {candidate.timeSignature}
                  {candidate.tpm !== undefined && ` · ${Math.round(candidate.tpm)} TPM`}
                </Button>
              ))}
              {(tempoCandidates ?? track.tempoCandidates ?? []).length > 0 && (
                <span className="library-track-details__bpm-save-note">
                  Выбор варианта сразу сохранит BPM и размер.
                </span>
              )}
            </div>
            {!analyzing &&
              tempoCandidates?.length === 0 &&
              Boolean(track.tempoCandidates?.length) && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={workflowLocked || applyingTempo}
                  onClick={() => setTempoCandidates(undefined)}
                >
                  Показать варианты BPM
                </Button>
              )}
            {analysisMessage && <div role="status">{analysisMessage}</div>}
            {analysisError && <div role="alert">{analysisError}</div>}
          </section>
          <section
            className="library-track-details__section"
            aria-label={group ? 'Общие теги' : 'Теги трека'}
          >
            <h3>{group ? 'Общие теги' : 'Теги трека'}</h3>
            <div className="library-track-details__tags">
              {(['dance', 'general'] as const).map((type) => (
                <div
                  className="library-track-details__tag-group"
                  key={type}
                  role="group"
                  aria-label={type === 'dance' ? 'Танец' : 'Обычный'}
                >
                  <h4>{type === 'dance' ? 'Танец' : 'Обычный'}</h4>
                  <LibraryTagSet
                    key={group?.id ?? track.id}
                    className="library-track-details__tag-set"
                    type={type}
                    tags={sharedTags.filter(
                      (tag) => getLibraryTagType(tag, tagTypesByName) === type,
                    )}
                    renderTag={(tag) => (
                      <Chip
                        className="library-tag-chip"
                        label={tag}
                        onRemove={workflowLocked ? undefined : () => toggleSharedTag(tag)}
                        removeLabel={
                          workflowLocked
                            ? undefined
                            : `Снять тег «${tag}» с ${group ? 'группы' : 'трека'}`
                        }
                      />
                    )}
                    editor={
                      workflowLocked
                        ? undefined
                        : {
                            label: type === 'dance' ? 'Добавить танец' : 'Добавить тег',
                            availableTags,
                            tagTypesByName,
                            onAdd: (tag) =>
                              group ? assignGroupTag(group.id, tag) : assignTag(track.id, tag),
                            onCreate: (tag, tagType) =>
                              group
                                ? createGroupTag(group.id, tag, tagType)
                                : createTag(track.id, tag, tagType),
                          }
                    }
                  />
                </div>
              ))}
            </div>
          </section>
          {error && <div role="alert">{error}</div>}
        </section>
        <section
          className="library-track-group__versions"
          aria-labelledby="library-track-group-versions-title"
        >
          <div className="library-track-group__section-header">
            <h3 id="library-track-group-versions-title">Варианты записи</h3>
            <span>{groupTracks.length}</span>
          </div>
          {group ? (
            <div className="library-track-group__list">
              {groupTracks.map((item) => (
                <LibraryTrackRow
                  key={item.id}
                  track={item}
                  variant="group"
                  availableTags={availableTags}
                  tagTypesByName={tagTypesByName}
                  sharedTags={sharedTags}
                  isSelected={item.id === selectedTrackId}
                  isActive={item.id === activeTrackId}
                  isPlaying={item.id === activeTrackId && playerStatus === 'playing'}
                  onSelect={selectTrack}
                  onToggleTag={
                    workflowLocked
                      ? undefined
                      : (tag) =>
                          void (
                            item.tags.includes(tag)
                              ? removeTag(item.id, tag)
                              : assignTag(item.id, tag)
                          ).catch(() => undefined)
                  }
                  onToggleSharedTag={workflowLocked ? undefined : toggleSharedTag}
                  onAssignTag={workflowLocked ? undefined : (tag) => assignTag(item.id, tag)}
                  onCreateTag={
                    workflowLocked ? undefined : (tag, type) => createTag(item.id, tag, type)
                  }
                  onPlay={play}
                  onPause={pausePlayback}
                  playbackUnavailableReason={
                    item.audioFilePath ? undefined : 'Аудиофайл не подключён к записи'
                  }
                />
              ))}
            </div>
          ) : (
            <div className="library-track-group__empty" role="status">
              У этой записи нет связанных версий
            </div>
          )}
        </section>
        <section className="library-track-group__audio">
          <Disclosure
            title="Аудиофайлы"
            defaultExpanded
            summary={String(track.audioFileFormats.length)}
            className="library-track-group__audio-disclosure"
          >
            <div className="library-track-group__audio-list">
              {track.durationSeconds !== undefined && (
                <span className="library-track-group__audio-file">
                  Длительность {formatDuration(track.durationSeconds)}
                </span>
              )}
              {track.audioFileFormats.length ? (
                track.audioFileFormats.map((format) => (
                  <span className="library-track-group__audio-file" key={format}>
                    {format}
                  </span>
                ))
              ) : (
                <span>Аудиофайл не подключён</span>
              )}
            </div>
          </Disclosure>
        </section>
      </div>
    </div>
  );
};
