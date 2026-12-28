import type { PartyQrDisplayProps, PartyQrStyle } from '../../themes';

import { PartyQrCode } from './PartyQrCode';

export const resolveQrLogo = (settings?: Record<string, unknown>, fallback?: string) => {
  const uploaded = settings?.qrLogoUrl;
  return typeof uploaded === 'string' && uploaded.trim() ? uploaded.trim() : fallback;
};

export const createQrDisplay = (
  resolveStyle: (settings?: Record<string, unknown>) => PartyQrStyle,
  fallbackLogo?: string,
) => {
  const ThemeQrDisplay = ({ value, title, settings }: PartyQrDisplayProps) => (
    <PartyQrCode
      value={value}
      title={title}
      style={resolveStyle(settings)}
      logoSrc={resolveQrLogo(settings, fallbackLogo)}
    />
  );
  return ThemeQrDisplay;
};
