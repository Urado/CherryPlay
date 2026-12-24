import { DEFAULT_PARTY_THEME_ID, isValidPartyTheme } from '@cherryplay/components';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { PartyQrPageContent } from '../components/PartyQrPageContent';
import { ROUTES } from '../constants/routes';
import { partyApiService } from '../services/partyApiService';
import type { PublicPartyDto } from '../types/api';

export const PartyQrPage = () => {
  const { shortCode } = useParams<{ shortCode: string }>();
  const [party, setParty] = useState<PublicPartyDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const themeId =
    party && isValidPartyTheme(party.partyThemeId) ? party.partyThemeId : DEFAULT_PARTY_THEME_ID;

  useEffect(() => {
    if (!shortCode) {
      setError('Не указан код вечеринки.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    partyApiService
      .getPublicParty(shortCode)
      .then((data) => {
        if (!cancelled) setParty(data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Вечеринка не найдена');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shortCode]);

  useEffect(() => {
    const displayTitle = party?.title?.trim() || party?.name.trim();
    if (displayTitle) document.title = `QR-код — ${displayTitle}`;
  }, [party]);

  const title = party?.title?.trim() || party?.name || 'Вечеринка';
  const partyUrl = shortCode
    ? new URL(ROUTES.PARTY_VIEW(shortCode), window.location.origin).toString()
    : '';

  return (
    <PartyQrPageContent
      themeId={themeId}
      backPath={shortCode ? ROUTES.PARTY_VIEW(shortCode) : undefined}
      value={party ? partyUrl : undefined}
      title={party ? title : undefined}
      settings={party?.customizationSettings}
      loading={loading}
      error={error}
    />
  );
};
