import React from 'react';

interface PartyEditorGroupProps {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  /** На всю ширину сетки (две колонки) */
  wide?: boolean;
}

export const PartyEditorGroup: React.FC<PartyEditorGroupProps> = ({
  id,
  title,
  description,
  children,
  className = '',
  wide = false,
}) => (
  <section
    className={`party-editor-group${wide ? ' party-editor-group--wide' : ''} ${className}`.trim()}
    aria-labelledby={id}
  >
    <header className="party-editor-group__header">
      <h3 id={id} className="party-editor-group__title">
        {title}
      </h3>
      {description ? <p className="party-editor-group__description">{description}</p> : null}
    </header>
    <div className="party-editor-group__body">{children}</div>
  </section>
);

interface PartyEditorFieldProps {
  label: string;
  htmlFor?: string;
  fullWidth?: boolean;
  hint?: string;
  children: React.ReactNode;
}

export const PartyEditorField: React.FC<PartyEditorFieldProps> = ({
  label,
  htmlFor,
  fullWidth = false,
  hint,
  children,
}) => (
  <div className={`party-editor-field${fullWidth ? ' party-editor-field--full' : ''}`}>
    <label className="party-editor-label" htmlFor={htmlFor}>
      <span className="party-editor-label-text">{label}</span>
      {hint ? <span className="party-editor-field-hint">{hint}</span> : null}
      {children}
    </label>
  </div>
);
