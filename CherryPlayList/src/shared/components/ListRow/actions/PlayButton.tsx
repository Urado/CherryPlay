import { PlaybackControlButton } from '@cherryplay/components';
import React from 'react';

import { useListRowContext } from '../ListRowContext';

export interface PlayButtonProps {
  onPlay?: () => void;
  onPause?: () => void;
  disabled?: boolean;
  disabledTitle?: string;
  ariaLabel?: string;
}

export const PlayButton: React.FC<PlayButtonProps> = ({
  onPlay,
  onPause,
  disabled = false,
  disabledTitle,
  ariaLabel,
}) => {
  // isLocked still blocks drag/edit on played/current rows; demo play must stay clickable.
  const { baseClassName, isActive, isPlaying } = useListRowContext();

  const playing = isActive && isPlaying;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled) {
      return;
    }
    if (playing && onPause) {
      onPause();
    } else if (onPlay) {
      onPlay();
    }
  };

  return (
    <PlaybackControlButton
      control={playing ? 'pause' : 'play'}
      size="sm"
      onClick={handleClick}
      className={`${baseClassName}-play ${isActive ? 'active' : ''}`}
      disabled={disabled}
      title={disabled ? disabledTitle : undefined}
      aria-label={ariaLabel ?? (playing ? 'Pause' : 'Play')}
    />
  );
};

PlayButton.displayName = 'ListRow.PlayButton';
