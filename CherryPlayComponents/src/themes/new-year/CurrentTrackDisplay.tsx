import React from 'react';

import { findTrack } from '../../core/utils/playlist';
import { stripLastExtension } from '../../core/utils/string';
import { formatTime } from '../../core/utils/time';
import { PartyPlaylistData, PlaybackState, PlayerItem } from '../../types';

export interface NewYearCurrentTrackDisplayProps {
  playbackState: PlaybackState | null;
  playlist: PartyPlaylistData | { items: PlayerItem[] };
  className?: string;
  themeId?: string;
}

export const CurrentTrackDisplay: React.FC<NewYearCurrentTrackDisplayProps> = ({
  playbackState,
  playlist,
  className = '',
}) => {
  const track = playbackState?.currentTrackId
    ? findTrack(playlist.items, playbackState.currentTrackId)
    : null;
  const duration = Math.max(0, playbackState?.duration || track?.duration || 0);
  const elapsed = Math.max(0, playbackState?.position ?? 0);
  const position = duration > 0 ? Math.min(duration, elapsed) : elapsed;
  const progress = duration > 0 ? position / duration : 0;
  const status =
    playbackState?.status === 'playing'
      ? 'Сейчас играет'
      : playbackState?.status === 'paused'
        ? 'Пауза'
        : playbackState?.status === 'ended'
          ? 'Завершено'
          : 'Ожидание';

  return (
    <section
      className={`party-current-track-display ${className}`}
      data-theme="new-year"
      aria-label="Текущий трек"
    >
      {track?.type === 'track' ? (
        <>
          <div className="party-current-track-status">{status}</div>
          <div className="party-current-track-name">{stripLastExtension(track.name)}</div>
          <div className="party-current-track-time">
            <span>{formatTime(position)}</span>
            <span>{duration > 0 ? formatTime(duration) : '—:—'}</span>
          </div>
          <div
            className="party-current-track-progress"
            role="progressbar"
            aria-label="Прогресс трека"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={duration > 0 ? Math.round(progress * 100) : undefined}
            aria-valuetext={
              duration > 0 ? `${Math.round(progress * 100)}%` : 'Длительность неизвестна'
            }
          >
            <div
              className="party-current-track-progress-bar"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </>
      ) : (
        <div className="party-current-track-name">Нет воспроизведения</div>
      )}
    </section>
  );
};
