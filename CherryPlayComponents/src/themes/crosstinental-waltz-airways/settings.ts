import type { ThemeMetadata } from '../themeMetadata';

export const CROSSTINENTAL_WALTZ_AIRWAYS_LOGO_ASSET_URL = new URL(
  './images/crosstinental-waltz-airways-logo.png',
  import.meta.url,
).href;
export const CROSSTINENTAL_WALTZ_AIRWAYS_GLOBE_ASSET_URL = new URL(
  './images/crosstinental-waltz-airways-globe.png',
  import.meta.url,
).href;

export const CROSSTINENTAL_WALTZ_AIRWAYS_THEME_METADATA: ThemeMetadata = {
  id: 'crosstinental-waltz-airways',
  defaultCustomizationSettings: {},
  customizationOptions: [],
};
