import { LIBRARY_TRACK_GROUP_WORKSPACE_ID, LIBRARY_WORKSPACE_ID } from '@core/constants/workspace';
import type { IWorkspaceModule } from '@core/interfaces';
import { workspaceRegistry } from '@core/registry';

import { LibraryTrackGroupView } from './LibraryTrackGroupView';
import { LibraryView } from './LibraryView';

const LibraryModule: IWorkspaceModule = {
  id: LIBRARY_WORKSPACE_ID,
  type: 'library',
  name: 'Библиотека',
  component: LibraryView,
  minWidth: 360,
  minHeight: 300,
};

const LibraryTrackGroupModule: IWorkspaceModule = {
  id: LIBRARY_TRACK_GROUP_WORKSPACE_ID,
  type: 'library-track-group',
  name: 'Группа треков',
  component: LibraryTrackGroupView,
  minWidth: 240,
  minHeight: 200,
};

workspaceRegistry.register(LibraryModule);
workspaceRegistry.register(LibraryTrackGroupModule);

export { LibraryTrackGroupView, LibraryView };
export { LibraryModule, LibraryTrackGroupModule };
