import { getPartyThemeOrDefault } from '../../themes';

export interface ThemedPartyQrDisplayProps {
  themeId: string;
  value: string;
  title: string;
  settings?: Record<string, unknown>;
}

export const PartyQrDisplay = ({ themeId, value, title, settings }: ThemedPartyQrDisplayProps) => {
  const Display = getPartyThemeOrDefault(themeId).components.QrDisplay;

  return <Display value={value} title={title} settings={settings} />;
};
