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
  onEscape?: () => void;
  onBackdropClose?: () => void;
  onContentElement?: (element: HTMLDivElement | null) => void;
  children: React.ReactNode;
}

const escapeSelector =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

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
  onEscape,
  onBackdropClose,
  onContentElement,
  children,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();

  const setContentRef = useCallback(
    (element: HTMLDivElement | null) => {
      contentRef.current = element;
      onContentElement?.(element);
      if (!element || !open || wasOpenRef.current) return;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      wasOpenRef.current = true;
      element.focus();
    },
    [onContentElement, open],
  );

  useEffect(() => {
    if (open || !wasOpenRef.current) return;
    previousFocusRef.current?.focus();
    previousFocusRef.current = null;
    wasOpenRef.current = false;
  }, [open]);

  useEffect(() => {
    const content = contentRef.current;
    if (!open || !content) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onEscape?.();
    };
    content.addEventListener('cancel', handleCancel);
    return () => content.removeEventListener('cancel', handleCancel);
  }, [onEscape, open]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!open || !overlay || !onBackdropClose) return;
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target === overlay) onBackdropClose();
    };
    overlay.addEventListener('click', handleBackdropClick);
    return () => overlay.removeEventListener('click', handleBackdropClick);
  }, [onBackdropClose, open]);

  useEffect(() => {
    const content = contentRef.current;
    if (!open || !content) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onEscape?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = overlayRef.current?.querySelectorAll<HTMLElement>(escapeSelector);
      const elements = Array.from(focusable ?? []);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first || !last) {
        event.preventDefault();
        contentRef.current?.focus();
      } else if (document.activeElement === contentRef.current && event.shiftKey) {
        event.preventDefault();
        last.focus();
      } else if (document.activeElement === contentRef.current) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    content.addEventListener('keydown', handleKeyDown);
    return () => content.removeEventListener('keydown', handleKeyDown);
  }, [onEscape, open]);

  if (!open) return null;

  return (
    <div ref={overlayRef} className="modal-overlay">
      <div
        ref={setContentRef}
        className={['modal-content', 'library-workflow-dialog', dialogClassName]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="modal-header library-workflow-dialog__header">
          <div>
            <h2 id={titleId} className="modal-title">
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
        <div
          className={['modal-body', 'library-workflow-dialog__body', bodyClassName]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </div>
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
        {footer && (
          <footer className="modal-footer library-workflow-dialog__footer">{footer}</footer>
        )}
      </div>
    </div>
  );
};
