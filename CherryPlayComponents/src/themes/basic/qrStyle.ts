import { resolveBasicThemePalette } from './palette';

export const resolveBasicQrStyle = (settings?: Partial<Record<string, unknown>>) => {
  const palette = resolveBasicThemePalette(settings).palette;
  return {
    foreground: palette.textPrimary,
    background: palette.backgroundPrimary,
    accent: palette.accentPrimary,
    frame: 'simple',
  };
};
