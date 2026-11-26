import React, { useCallback, useEffect, useId, useRef } from 'react';

import './LibraryWorkflowDialog.css';

interface WorkflowProgress {
  message: string;
  processed: number;
  total: number;
  ariaLabel: string;
  currentPath?: string;
  action?: React.ReactNode;
}

interface WorkflowErrorItem {
  path: string;
  message: string;
}

interface WorkflowErrors {
  label: string;
  heading?: string;
  items: WorkflowErrorItem[];
}

interface Props {
  open: boolean;
  title: string;
  headerContent?: React.ReactNode;
  bodyClassName?: string;
  dialogClassName?: string;
  progress?: WorkflowProgress | null;
  error?: React.ReactNode;
  errors?: WorkflowErrors;
  footer?: React.ReactNode;
  modal?: boolean;
  onEscape?: () => void;
  onBackdropClose?: () => void;
  onContentElement?: (element: HTMLElement | null) => void;
  children: React.ReactNode;
}

export const LibraryWorkflowDialog: React.FC<Props> = ({
  open,
  title,
  headerContent,
  bodyClassName,
  dialogClassName,
  progress,
  error,
  errors,
  footer,
  modal = false,
  onEscape,
  onBackdropClose,
  onContentElement,
  children,
}) => {
  const titleId = useId();
  const contentRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const setContentRef = useCallback(
    (element: HTMLElement | null) => {
      contentRef.current = element;
      onContentElement?.(element);
      if (modal && element && !previousFocusRef.current) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        element.focus();
      }
    },
    [modal, onContentElement],
  );

  useEffect(() => {
    if (modal && open) return;
    previousFocusRef.current?.focus();
    previousFocusRef.current = null;
  }, [modal, open]);

  useEffect(() => {
    if (!modal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onEscape?.();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [modal, onEscape]);

  useEffect(() => {
    const content = contentRef.current;
    if (!modal || !content) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onEscape?.();
    };
    content.addEventListener('cancel', handleCancel);
    return () => content.removeEventListener('cancel', handleCancel);
  }, [modal, onEscape, open]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!modal || !overlay || !onBackdropClose) return;
    const handleClick = (event: MouseEvent) => {
      if (event.target === overlay) onBackdropClose();
    };
    overlay.addEventListener('click', handleClick);
    return () => overlay.removeEventListener('click', handleClick);
  }, [modal, onBackdropClose]);

  if (!open) return null;

  const content = (
    <section
      ref={setContentRef}
      className={[modal ? 'modal-content' : null, 'library-workflow-content', dialogClassName]
        .filter(Boolean)
        .join(' ')}
      role={modal ? 'dialog' : undefined}
      aria-modal={modal || undefined}
      aria-labelledby={titleId}
      tabIndex={modal ? -1 : undefined}
    >
      <header className="library-workflow-dialog__header">
        <div>
          <h2 id={titleId} className="library-workflow-dialog__title">
            {title}
          </h2>
          {headerContent}
        </div>
      </header>
      {progress && (
        <section className="library-workflow-dialog__progress" aria-live="polite">
          <p>{progress.message}</p>
          {progress.total > 0 ? (
            <progress
              aria-label={progress.ariaLabel}
              max={progress.total}
              value={progress.processed}
            />
          ) : (
            <progress aria-label={progress.ariaLabel} />
          )}
          {progress.currentPath && <code>{progress.currentPath}</code>}
          {progress.action}
        </section>
      )}
      {error && (
        <p className="library-workflow-dialog__error" role="alert">
          {error}
        </p>
      )}
      <div className={['library-workflow-dialog__body', bodyClassName].filter(Boolean).join(' ')}>
        {children}
        {errors && errors.items.length > 0 && (
          <section className="library-workflow-dialog__errors" aria-label={errors.label}>
            {errors.heading && <h3>{errors.heading}</h3>}
            <ul>
              {errors.items.map((item) => (
                <li key={item.path}>
                  <code>
                    {item.path}: {item.message}
                  </code>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {footer && <footer className="library-workflow-dialog__footer">{footer}</footer>}
    </section>
  );

  if (!modal) return content;

  return (
    <div ref={overlayRef} className="modal-overlay">
      {content}
    </div>
  );
};
