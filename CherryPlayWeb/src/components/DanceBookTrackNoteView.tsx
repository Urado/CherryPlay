import type { DanceBookNoteViewProps } from '@cherryplay/components';
import React from 'react';

import './DanceBookPanel.css';

export const DanceBookTrackNoteView: React.FC<DanceBookNoteViewProps> = ({
  itemId,
  itemName,
  isCancelled,
  hasNote,
  isOpen,
  draft,
  saveFailed,
  maxLength,
  disabled,
  anchorName,
  triggerRef,
  popoverRef,
  textareaRef,
  onToggle,
  onChange,
  onCancel,
  onSave,
}) => {
  const triggerLabel = hasNote ? `Заметка есть: ${itemName}` : `Добавить заметку: ${itemName}`;

  return (
    <div className="dance-book-inline-entry">
      <button
        ref={triggerRef}
        className="dance-book-inline-trigger"
        style={{ anchorName }}
        type="button"
        title={triggerLabel}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={`dance-book-popup-${itemId}`}
        onClick={onToggle}
      >
        <svg className="dance-book-note-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none">
          <path d="M5 2.75h6.25L16.5 8v8.75a.5.5 0 0 1-.5.5H5a1.5 1.5 0 0 1-1.5-1.5v-11A2 2 0 0 1 5 2.75Z" />
          <path d="M11 3v5h5M6.5 11h7M6.5 14h7" />
        </svg>
        <span className={hasNote ? 'dance-book-note-indicator is-saved' : 'dance-book-note-indicator'} aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          id={`dance-book-popup-${itemId}`}
          ref={popoverRef}
          className="dance-book-popover"
          style={{ positionAnchor: anchorName }}
          role="dialog"
          aria-label={`Заметка: ${itemName}`}
        >
          <div className="dance-book-popover-header">
            <div className="dance-book-popover-heading">
              <h2 className="dance-book-popover-title">Заметка</h2>
              <p className="dance-book-popover-description">
                Личные заметки к пунктам программы сохраняются только в этом браузере.
              </p>
            </div>
            <button type="button" className="dance-book-popover-close" onClick={onCancel} aria-label="Закрыть без сохранения" title="Закрыть без сохранения">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {isCancelled && <span className="dance-book-cancelled-status">Пункт отменён</span>}
          <textarea
            ref={textareaRef}
            id={`dance-book-inline-${itemId}`}
            aria-label={`Заметка: ${itemName}`}
            className="dance-book-inline-textarea"
            rows={2}
            value={draft}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          />
          <span>
            {Array.from(draft).length}/{maxLength}
          </span>
          {saveFailed && (
            <span role="alert">Не удалось сохранить заметку. Черновик сохранён в этом окне.</span>
          )}
          <div className="dance-book-popover-actions">
            <button type="button" onClick={onSave}>
              Готово
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
