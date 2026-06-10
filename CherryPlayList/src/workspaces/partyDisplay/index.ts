import { PARTY_DISPLAY_WORKSPACE_ID, registerWorkspaceType } from '@core/constants/workspace';
import { IWorkspaceModule } from '@core/interfaces';
import { workspaceRegistry } from '@core/registry';

import { PartyDisplayWorkspaceWrapper } from './PartyDisplayWorkspaceWrapper';

registerWorkspaceType(PARTY_DISPLAY_WORKSPACE_ID, 'partyDisplay');

const PartyDisplayModule: IWorkspaceModule = {
  id: PARTY_DISPLAY_WORKSPACE_ID,
  type: 'partyDisplay',
  name: 'Party Display',
  component: PartyDisplayWorkspaceWrapper,
};

workspaceRegistry.register(PartyDisplayModule);

export { PartyDisplayWorkspaceView } from './PartyDisplayWorkspaceView';
export { PartyDisplayWorkspaceWrapper } from './PartyDisplayWorkspaceWrapper';
export default PartyDisplayModule;
