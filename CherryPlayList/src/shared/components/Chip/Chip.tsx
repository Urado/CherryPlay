import { IconButton } from '@cherryplay/components';
import CloseIcon from '@mui/icons-material/Close';
import React from 'react';

import './Chip.css';

export interface ChipProps {
  label: string;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
  'aria-label'?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  onRemove,
  removeLabel,
  className,
  'aria-label': ariaLabel,
}) => {
  const classNames = ['cp-chip', className].filter(Boolean).join(' ');

  return (
    <span className={classNames} aria-label={ariaLabel} title={label}>
      <span className="cp-chip__label">{label}</span>
      {onRemove && removeLabel && (
        <IconButton
          className="cp-chip__remove"
          icon={<CloseIcon fontSize="inherit" />}
          aria-label={removeLabel}
          title={removeLabel}
          variant="ghost"
          size="sm"
          borderless
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        />
      )}
    </span>
  );
};
