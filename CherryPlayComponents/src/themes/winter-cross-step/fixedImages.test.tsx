import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { partyViewerStatusFromId } from '../../constants/partyViewerStatus';
import type { PartyDisplayData } from '../../types';
import { getThemeMetadata } from '../themeMetadata';

import { WinterCrossStepTheme } from '.';

vi.mock('../../components/PartyQrCode/PartyQrCode', () => ({
  PartyQrCode: ({ logoSrc }: { logoSrc: string }) => <span>{logoSrc}</span>,
}));

describe('winter cross step fixed images', () => {
  it('exposes no customization controls or settings', () => {
    const Editor = WinterCrossStepTheme.components.CustomizationEditor!;
    expect(
      renderToStaticMarkup(
        <Editor customizationSettings={{}} onCustomizationSettingsChange={() => {}} />,
      ),
    ).toBe('');
    expect(WinterCrossStepTheme.customizationOptions).toEqual([]);
    expect(getThemeMetadata('winter-cross-step-10').defaultCustomizationSettings).toEqual({});
    expect(getThemeMetadata('winter-cross-step-10').customizationOptions).toEqual([]);
  });

  it('ignores saved image URLs for the page and QR code', () => {
    const data = {
      partyId: 'party',
      partyName: 'Party',
      themeId: 'winter-cross-step-10',
      playlist: { items: [], totalDuration: 0, totalTracks: 0 },
      isSessionActive: true,
      viewerStatus: partyViewerStatusFromId('live'),
      customizationSettings: {
        backgroundImageUrl: 'https://example.test/background.png',
        headerImageUrl: 'https://example.test/header.png',
        qrLogoUrl: 'https://example.test/logo.png',
      },
    } as unknown as PartyDisplayData;
    const Display = WinterCrossStepTheme.components.PartyDisplay;
    const QrDisplay = WinterCrossStepTheme.components.QrDisplay;
    const page = renderToStaticMarkup(<Display data={data} />);
    const qr = renderToStaticMarkup(
      <QrDisplay
        value="https://example.test/party"
        title="Party"
        settings={data.customizationSettings}
      />,
    );

    expect(page).toContain('images/winter-cross-step-background.png');
    expect(page).toContain('images/winter-cross-step-emblem.png');
    expect(page).not.toContain('example.test');
    expect(qr).toContain('images/winter-cross-step-emblem.png');
    expect(qr).not.toContain('example.test/logo.png');
  });
});
