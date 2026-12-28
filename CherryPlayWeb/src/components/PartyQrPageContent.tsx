import { PartyQrDisplay, usePartyThemeVars } from '@cherryplay/components';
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

  return (
    <div className="party-qr-page" data-theme={themeId} style={themeVars}>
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
