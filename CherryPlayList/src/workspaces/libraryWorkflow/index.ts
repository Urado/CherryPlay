import { LIBRARY_WORKFLOW_WORKSPACE_ID } from '@core/constants/workspace';
import type { IWorkspaceModule } from '@core/interfaces';
import { workspaceRegistry } from '@core/registry';

import { LibraryWorkflowWorkspaceView } from './LibraryWorkflowWorkspaceView';

const LibraryWorkflowWorkspaceModule: IWorkspaceModule = {
  id: LIBRARY_WORKFLOW_WORKSPACE_ID,
  type: 'library-workflow',
  name: 'Импорт и сканирование медиатеки',
  component: LibraryWorkflowWorkspaceView,
  minWidth: 360,
  minHeight: 300,
};

workspaceRegistry.register(LibraryWorkflowWorkspaceModule);

export { LibraryWorkflowWorkspaceModule };
