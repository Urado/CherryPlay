import type { WorkspaceId } from '@core/types/workspace';
import { render } from '@testing-library/react';
import React, { useRef } from 'react';

import { LibraryWorkflowWindowHost } from '../../../src/app/components/LibraryWorkflowWindowHost';
import { LibraryView } from '../../../src/workspaces/library/LibraryView';
import { LibraryWorkflowContent } from '../../../src/workspaces/library/LibraryWorkflowContent';

interface LibraryApplicationProps {
  children: React.ReactNode;
}

const LibraryApplication: React.FC<LibraryApplicationProps> = ({ children }) => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, controls) => (
        <LibraryWorkflowContent mode={mode} workspaceId={workspaceId} controls={controls} />
      )}
    >
      <div ref={contentContainerRef}>{children}</div>
    </LibraryWorkflowWindowHost>
  );
};

export const renderInLibraryApplication = (workspaceId: WorkspaceId, zoneId: string) =>
  render(
    <LibraryApplication>
      <LibraryView workspaceId={workspaceId} zoneId={zoneId} />
    </LibraryApplication>,
  );
