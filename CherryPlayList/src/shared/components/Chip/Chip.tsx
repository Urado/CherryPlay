import { IconButton } from '@cherryplay/components';
import CheckIcon from '@mui/icons-material/Check';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CloseIcon from '@mui/icons-material/Close';
import React from 'react';

import './Chip.css';

export interface ChipProps {
  label: string;
  onRemove?: () => void;
  removeLabel?: string;
  toggle?: {
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  };
  drag?: {
    hint: string;
    onStart: React.DragEventHandler<HTMLSpanElement>;
    onEnd: React.DragEventHandler<HTMLSpanElement>;
  };
  className?: string;
  'aria-label'?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  onRemove,
  removeLabel,
  toggle,
  drag,
  className,
  'aria-label': ariaLabel,
}) => {
  const classNames = ['cp-chip', toggle && !toggle.checked && 'cp-chip--unchecked', className]
    .filter(Boolean)
    .join(' ');
  const toggleIcon = toggle?.checked ? (
    <CheckIcon fontSize="inherit" />
  ) : (
    <CheckBoxOutlineBlankIcon fontSize="inherit" />
  );

  return (
    <span
      className={classNames}
      aria-label={ariaLabel}
      title={drag?.hint ?? label}
      draggable={drag ? true : undefined}
      onDragStart={drag?.onStart}
      onDragEnd={drag?.onEnd}
    >
      <span className="cp-chip__label">{label}</span>
      {toggle ? (
        <IconButton
          className="cp-chip__toggle"
          icon={toggleIcon}
          role="checkbox"
          aria-checked={toggle.checked}
          disabled={toggle.disabled}
          aria-label={label}
          title={drag?.hint ?? label}
          variant="ghost"
          size="sm"
          borderless
          onKeyDown={toggle.onKeyDown}
          onClick={(event) => {
            event.stopPropagation();
            toggle.onChange(!toggle.checked);
          }}
        />
      ) : (
        onRemove &&
        removeLabel && (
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
        )
      )}
    </span>
  );
};
