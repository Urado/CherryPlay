import React from 'react';

import { WorkspaceId } from '@core/types/workspace';
import { getAppMode } from '@shared/platform';
import { useSettingsStore } from '@shared/stores';

import { PartyDisplayWorkspaceView } from './PartyDisplayWorkspaceView';

interface PartyDisplayWorkspaceWrapperProps {
  workspaceId: WorkspaceId;
  zoneId: string;
}

export const PartyDisplayWorkspaceWrapper: React.FC<PartyDisplayWorkspaceWrapperProps> = (
  props,
) => {
  const { enableStreaming } = useSettingsStore();
  const isDemoMode = getAppMode() === 'demo';

  if (!enableStreaming) {
    return (
      <div className="party-display-workspace party-display-workspace--disabled">
        <div className="party-display-workspace__disabled-message">
          {isDemoMode ? (
            <>
              <p>Трансляция отключена</p>
              <p>Включите «Стриминг» в настройках или используйте layout с Party в демо.</p>
            </>
          ) : (
            <>
              <p>Стриминг отключён</p>
              <p>Для превью вечеринки включите стриминг в настройках</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return <PartyDisplayWorkspaceView {...props} />;
};
