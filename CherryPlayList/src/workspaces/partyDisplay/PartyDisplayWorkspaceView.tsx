import { AuthForm } from '@cherryplay/components';
import React from 'react';

import { WorkspaceId } from '@core/types/workspace';
import { authService } from '@shared/services/authService';
import { useAuthStore } from '@shared/stores';

import { usePartyPreviewDraftSync } from '../party/hooks/usePartyPreviewDraftSync';
import { usePartyPreviewModel } from '../party/hooks/usePartyPreviewModel';
import { PartyPreview } from '../party/PartyPreview';

import './PartyDisplayWorkspaceView.css';

interface PartyDisplayWorkspaceViewProps {
  workspaceId: WorkspaceId;
  zoneId: string;
}

export const PartyDisplayWorkspaceView: React.FC<PartyDisplayWorkspaceViewProps> = ({
  workspaceId: _workspaceId,
  zoneId: _zoneId,
}) => {
  const isAuth = useAuthStore((state) => state.isAuthenticated());
  usePartyPreviewDraftSync();
  const preview = usePartyPreviewModel();

  if (!isAuth) {
    return (
      <div className="party-display-workspace">
        <AuthForm
          title="Требуется авторизация"
          description="Для превью вечеринки необходимо войти в аккаунт"
          compact
          authService={authService}
        />
      </div>
    );
  }

  return (
    <div className="party-display-workspace">
      <h3 className="party-display-workspace__title">Превью (как будет выглядеть в браузере)</h3>
      <PartyPreview
        playlist={preview.playlist}
        themeId={preview.themeId}
        customizationSettings={preview.customizationSettings}
        playbackState={preview.playbackState}
        partyName={preview.partyName}
        subtitle={preview.subtitle}
      />
    </div>
  );
};
