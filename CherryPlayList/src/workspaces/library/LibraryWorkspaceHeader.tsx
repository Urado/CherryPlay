import { WorkspaceHeader } from '@shared/components';
import React from 'react';

interface LibraryWorkspaceHeaderProps {
  title: string;
  trackCount: number;
  libraryDirectory: string | null;
}

const ignoreNameChange = (_name: string): void => undefined;
const ignoreAction = (): void => undefined;

export const LibraryWorkspaceHeader: React.FC<LibraryWorkspaceHeaderProps> = ({
  title,
  trackCount,
  libraryDirectory,
}) => {
  const libraryName = libraryDirectory?.split(/[\\/]/).filter(Boolean).at(-1);
  return (
    <WorkspaceHeader
      name={title}
      onNameChange={ignoreNameChange}
      itemCount={0}
      totalDuration={0}
      compactStats
      className="library-workspace__header"
      titleControl={<span className="library-workspace__title">{title}</span>}
      hasSelectedItems={false}
      selectedCount={0}
      onSelectAll={ignoreAction}
      onDeselectAll={ignoreAction}
      extraStats={
        <>
          <span className="library-workspace__count">{trackCount} треков</span>
          {libraryDirectory && libraryName && (
            <details className="library-workspace__root" title={libraryDirectory}>
              <summary aria-label={'Путь к библиотеке: ' + libraryDirectory}>{libraryName}</summary>
              <code>{libraryDirectory}</code>
            </details>
          )}
        </>
      }
    />
  );
};
