import React, { useId } from 'react';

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
  children,
}) => {
  const titleId = useId();

  if (!open) return null;

  return (
    <section
      className={['library-workflow-content', dialogClassName].filter(Boolean).join(' ')}
      aria-labelledby={titleId}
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
};
