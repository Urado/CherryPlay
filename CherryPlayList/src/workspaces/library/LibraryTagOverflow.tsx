import React from 'react';

import type { LibraryTagType } from './libraryData';
import { LibraryTagPicker } from './LibraryTagPicker';

interface Props {
  tags: readonly string[];
  ariaLabel: string;
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  sharedTags?: readonly string[];
  onToggle?: (tag: string) => void;
}

export const LibraryTagOverflow: React.FC<Props> = ({
  tags,
  ariaLabel,
  tagTypesByName,
  sharedTags,
  onToggle,
}) => (
  <LibraryTagPicker
    label={'+' + tags.length}
    ariaLabel={ariaLabel}
    className="library-tag-picker--overflow"
    tags={tags}
    selectedTags={tags}
    tagTypesByName={tagTypesByName}
    sharedTags={sharedTags}
    readOnlyTags={!onToggle}
    showSelectionSummary={false}
    onToggle={onToggle}
  />
);
