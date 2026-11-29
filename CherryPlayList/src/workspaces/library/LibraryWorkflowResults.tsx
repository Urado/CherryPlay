import { Button, Disclosure } from '@cherryplay/components';
import * as React from 'react';
import { useId, useLayoutEffect, useState } from 'react';

import { VirtualScanRows } from './VirtualScanRows';
import './LibraryWorkflowResults.css';

interface ResultsProps {
  children: React.ReactNode;
  containerRef: React.RefCallback<HTMLDivElement>;
  ariaLabel?: string;
}

export const LibraryWorkflowResults: React.FC<ResultsProps> = ({
  children,
  containerRef,
  ariaLabel,
}) => {
  const resultsId = useId();
  const childArray = React.Children.toArray(children);
  const sections = childArray.filter(
    (child): child is React.ReactElement<SectionProps> =>
      React.isValidElement<SectionProps>(child) && React.Children.count(child.props.children) > 0,
  );
  const sectionIds = new Map(
    sections.map((section, index) => [section, `${resultsId}-section-${index}`]),
  );
  const jumpToSection = (sectionId: string) => {
    const section = document.getElementById(sectionId);
    const heading = section?.querySelector<HTMLButtonElement>('.cp-disclosure__toggle');
    if (!section || !heading) return;
    if (heading.getAttribute('aria-expanded') === 'false') heading.click();
    heading.focus({ preventScroll: true });
    heading.scrollIntoView?.({ block: 'nearest' });
  };

  return (
    <div className="library-workflow-results" aria-label={ariaLabel} ref={containerRef}>
      {sections.length > 1 && (
        <div
          className="library-workflow-results__overview"
          role="region"
          aria-label="Группы изменений"
        >
          {sections.map((section) => {
            const sectionId = sectionIds.get(section);
            if (!sectionId) return null;
            const { label, children: rows } = section.props;
            const count = rows.length;
            return (
              <Button
                key={sectionId}
                variant="ghost"
                size="sm"
                aria-label={`Перейти к группе «${label}» · ${count}`}
                aria-controls={sectionId}
                onClick={() => jumpToSection(sectionId)}
              >
                {label} · {count}
              </Button>
            );
          })}
        </div>
      )}
      {childArray.map((child) => {
        if (!React.isValidElement<SectionProps>(child)) return child;
        const sectionId = sectionIds.get(child);
        return sectionId ? React.cloneElement(child, { sectionId }) : child;
      })}
    </div>
  );
};

interface SectionProps {
  label: string;
  hasExistingTags: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  pinnedKey?: string | null;
  forceExpanded?: boolean;
  sectionId?: string;
  summaryItems?: readonly { label: string; count: number }[];
  children: React.ReactElement[];
}

export const LibraryWorkflowResultsSection: React.FC<SectionProps> = ({
  label,
  hasExistingTags,
  expanded,
  onExpandedChange,
  pinnedKey,
  forceExpanded = false,
  sectionId,
  summaryItems = [],
  children,
}) => {
  const [localExpanded, setLocalExpanded] = useState(true);
  const isExpanded = forceExpanded || (expanded ?? localExpanded);
  useLayoutEffect(() => {
    if (forceExpanded && expanded === undefined) setLocalExpanded(true);
  }, [forceExpanded, expanded]);

  return (
    <section
      className={`library-workflow-results__section${hasExistingTags ? ' library-workflow-results__section--has-existing' : ''}`}
      aria-label={label}
      id={sectionId}
    >
      <Disclosure
        title={`${label} · ${children.length}`}
        expanded={isExpanded}
        onExpandedChange={onExpandedChange ?? setLocalExpanded}
      >
        {summaryItems.length > 0 && (
          <div
            className="library-workflow-results__breakdown"
            role="group"
            aria-label="Типы изменений"
          >
            {summaryItems.map(({ label: itemLabel, count }) => (
              <span key={itemLabel}>
                {itemLabel} · {count}
              </span>
            ))}
          </div>
        )}
        {(isExpanded || children.length <= 30) && (
          <VirtualScanRows pinnedKey={pinnedKey}>{children}</VirtualScanRows>
        )}
      </Disclosure>
    </section>
  );
};
