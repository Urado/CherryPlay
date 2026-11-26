import {
  Button,
  Disclosure,
  FormInput,
  FormSelect,
  PlaybackControlButton,
} from '@cherryplay/components';
import type { WorkspaceId } from '@core/types/workspace';
import { Chip } from '@shared/components';
import { usePlaybackPreview } from '@shared/hooks';
import React, { useEffect, useRef, useState } from 'react';

import { tapTempo } from '../../../Domains/Library';

import { getLibraryTagType } from './libraryData';
import { useLibraryStore } from './libraryDomainStore';
import { LibraryTagPicker } from './LibraryTagPicker';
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
    setBpm,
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
  const [suggestedBpm, setSuggestedBpm] = useState<number | undefined>();
  const taps = useRef<number[]>([]);
  useEffect(() => {
    taps.current = [];
    setSuggestedBpm(undefined);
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
      <div className="library-track-group__empty" role="status">
        Выберите трек в библиотеке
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
            </div>
            <div className="library-track-details__bpm-actions">
              <Button
                variant="secondary"
                size="sm"
                disabled={workflowLocked}
                onClick={() => {
                  const now = performance.now();
                  taps.current = [...taps.current, now].slice(-7);
                  setSuggestedBpm(tapTempo(taps.current));
                }}
              >
                Настучать BPM
              </Button>
            </div>
            <div
              className="library-track-details__bpm-options"
              role="group"
              aria-label="Варианты BPM"
            >
              {track.bpm !== undefined && (
                <span className="library-track-details__bpm-option--current" aria-current="true">
                  <span>Текущий</span>
                  <strong>{track.bpm}</strong>
                  <span>{track.timeSignature ?? '—'}</span>
                </span>
              )}
              {suggestedBpm !== undefined && (
                <Button
                  className="library-track-details__bpm-option--tap"
                  variant="secondary"
                  size="sm"
                  disabled={workflowLocked}
                  aria-label={'Применить BPM ' + suggestedBpm}
                  onClick={() => {
                    void setBpm(track.id, suggestedBpm)
                      .then(() => {
                        setSuggestedBpm(undefined);
                        taps.current = [];
                      })
                      .catch(() => undefined);
                  }}
                >
                  Тап · {suggestedBpm} BPM
                </Button>
              )}
            </div>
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
                  {sharedTags
                    .filter((tag) => getLibraryTagType(tag, tagTypesByName) === type)
                    .map((tag) => (
                      <Chip
                        className="library-tag-chip"
                        key={tag}
                        label={tag}
                        onRemove={workflowLocked ? undefined : () => toggleSharedTag(tag)}
                        removeLabel={
                          workflowLocked
                            ? undefined
                            : `Снять тег «${tag}» с ${group ? 'группы' : 'трека'}`
                        }
                      />
                    ))}
                  {!workflowLocked && (
                    <LibraryTagPicker
                      className="library-tag-picker--row"
                      label="+"
                      ariaLabel={type === 'dance' ? 'Добавить танец' : 'Добавить тег'}
                      tags={availableTags.filter((tag) => !sharedTags.includes(tag))}
                      selectedTags={[]}
                      tagTypesByName={tagTypesByName}
                      tagTypeScope={type}
                      defaultTagType={type}
                      allTags={availableTags}
                      onToggle={toggleSharedTag}
                      onCreateTag={(tag, tagType) => {
                        void (
                          group
                            ? createGroupTag(group.id, tag, tagType)
                            : createTag(track.id, tag, tagType)
                        ).catch(() => undefined);
                      }}
                    />
                  )}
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
                  onCreateTag={
                    workflowLocked
                      ? undefined
                      : (tag, type) => void createTag(item.id, tag, type).catch(() => undefined)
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
