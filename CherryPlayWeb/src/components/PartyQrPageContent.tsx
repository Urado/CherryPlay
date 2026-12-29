import {
  PartyQrDisplay,
  WINTER_CROSS_STEP_BACKGROUND_ASSET_URL,
  usePartyThemeVars,
} from '@cherryplay/components';
import type { PartyThemeId } from '@cherryplay/components';
import { Link } from 'react-router-dom';

import { SiteFooter } from './SiteFooter';
import '../pages/PartyQrPage.css';

interface PartyQrPageContentProps {
  themeId: PartyThemeId;
  backPath?: string;
  value?: string;
  title?: string;
  settings?: Record<string, unknown>;
  loading?: boolean;
  error?: string | null;
}

export const PartyQrPageContent = ({
  themeId,
  backPath,
  value,
  title,
  settings,
  loading = false,
  error,
}: PartyQrPageContentProps) => {
  const themeVars = usePartyThemeVars(themeId, settings);
  const pageStyle = {
    ...themeVars,
    ...(themeId === 'winter-cross-step-10'
      ? {
          backgroundColor: '#110523',
          backgroundImage: `linear-gradient(135deg, rgb(17 5 35 / 58%), rgb(17 5 35 / 78%)), url("${WINTER_CROSS_STEP_BACKGROUND_ASSET_URL}")`,
          backgroundPosition: 'center',
          backgroundSize: 'cover',
        }
      : {}),
  };

  return (
    <div className="party-qr-page" data-theme={themeId} style={pageStyle}>
      <header className="party-qr-page-header">
        {backPath && (
          <Link to={backPath} className="party-view-back-btn" title="К вечеринке">
            ← К вечеринке
          </Link>
        )}
      </header>
      <main className="party-qr-page-main">
        {loading && <p>Загрузка…</p>}
        {!loading && error && (
          <p className="party-qr-page-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && value && title && (
          <>
            <p className="party-qr-page-description">Отсканируйте код, чтобы открыть вечеринку</p>
            <PartyQrDisplay value={value} title={title} themeId={themeId} settings={settings} />
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
};
