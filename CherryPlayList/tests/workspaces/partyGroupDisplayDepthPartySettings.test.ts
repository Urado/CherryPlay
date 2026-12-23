jest.mock('@cherryplay/components', () => ({
  convertLocalDateTimeToUtc: (value: string, timeZone: string) => `${value}@${timeZone}`,
  getDefaultTimeZone: () => 'Europe/Moscow',
  getDefaultCustomizationSettings: () => ({}),
  DEFAULT_PARTY_THEME_ID: 'basic',
}));

jest.mock('../../src/shared/services/ipcService', () => ({ ipcService: {} }));
jest.mock('../../src/shared/services/loudnessService', () => ({
  normalizeLoadedLoudness: (value: unknown) => value,
}));

import { DEFAULT_PROJECT_SETTINGS } from '../../src/core/types/project';
import { projectService } from '../../src/shared/services/projectService';
import { validateProjectFile } from '../../src/shared/utils/projectValidation';
import { buildUpdatePartyDto } from '../../src/workspaces/party/partyWorkspaceApiBuilders';
import {
  resetPartyWorkspaceState,
  usePartyWorkspaceStore,
} from '../../src/workspaces/party/partyWorkspaceStore';

describe('party group display depth', () => {
  beforeEach(() => resetPartyWorkspaceState());

  it('stores the setting locally without sending it as party metadata', () => {
    usePartyWorkspaceStore.getState().setGroupDisplayDepth(0);
    const state = usePartyWorkspaceStore.getState();
    const payload = buildUpdatePartyDto(state);
    expect(state.groupDisplayDepth).toBe(0);
    expect(state.customizationSettings).not.toHaveProperty('groupDisplayDepth');
    expect(payload).not.toHaveProperty('groupDisplayDepth');
    expect(payload.customizationSettings ?? {}).not.toHaveProperty('groupDisplayDepth');
  });

  it('roundtrips the setting in the project file', () => {
    const file = projectService.serializeProject({
      name: 'Depth settings',
      items: [],
      settings: { ...DEFAULT_PROJECT_SETTINGS },
      trackSettings: new Map(),
      groupSettings: new Map(),
      groupDisplayDepth: 7,
    });
    expect(file.groupDisplayDepth).toBe(7);
    expect(validateProjectFile(file).data?.groupDisplayDepth).toBe(7);
    expect(projectService.deserializeProject(file).groupDisplayDepth).toBe(7);
  });
});
