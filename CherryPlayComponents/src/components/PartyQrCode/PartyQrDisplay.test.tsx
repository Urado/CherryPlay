import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PARTY_THEME_REGISTRY } from '../../themes';

import { PartyQrDisplay } from './PartyQrDisplay';

describe('PartyQrDisplay', () => {
  it('uses the selected theme display with its resolved style and uploaded logo', () => {
    const theme = PARTY_THEME_REGISTRY.basic;
    const previous = theme.components.QrDisplay;
    const TestQrDisplay: NonNullable<typeof theme.components.QrDisplay> = ({ title, settings }) => (
      <div data-logo={String(settings?.qrLogoUrl)}>{title}</div>
    );
    theme.components.QrDisplay = TestQrDisplay;

    try {
      const markup = renderToStaticMarkup(
        <PartyQrDisplay
          themeId="basic"
          value="https://example.com"
          title="Party"
          settings={{ qrLogoUrl: ' https://example.com/logo.png ' }}
        />,
      );
      expect(markup).toContain('data-logo=" https://example.com/logo.png "');
      expect(markup).toContain('Party');
    } finally {
      theme.components.QrDisplay = previous;
    }
  });
});
