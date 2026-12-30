import type { ThemeMetadata } from '../themeMetadata';

export const WINTER_CROSS_STEP_BACKGROUND_IMAGE = '/images/winter-cross-step-background.png';
export const WINTER_CROSS_STEP_EMBLEM_IMAGE = '/images/winter-cross-step-emblem.png';
export const WINTER_CROSS_STEP_TITLE_IMAGE = '/images/winter-cross-step-title.png';
export const WINTER_CROSS_STEP_BACKGROUND_ASSET_URL = new URL(
  './images/winter-cross-step-background.png',
  import.meta.url,
).href;
export const WINTER_CROSS_STEP_EMBLEM_ASSET_URL = new URL(
  './images/winter-cross-step-emblem.png',
  import.meta.url,
).href;
export const WINTER_CROSS_STEP_TITLE_ASSET_URL = new URL(
  './images/winter-cross-step-title.png',
  import.meta.url,
).href;

const resolveImageSource = (
  source: string,
  documentBaseUri: string,
  appBaseUrl: string,
): string | null => {
  if (!source || source.length > 2048 || source.startsWith('//') || source.includes('\\')) {
    return null;
  }

  if (source.startsWith('/') || !/^[a-z][a-z\d+.-]*:/i.test(source)) {
    if (source.startsWith('../')) return null;

    try {
      const base = new URL(appBaseUrl, documentBaseUri);
      return new URL(source.replace(/^\/+/, ''), base).href;
    } catch {
      return null;
    }
  }

  try {
    const url = new URL(source);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

export const resolveWinterCrossStepImage = (
  value: unknown,
  fallback: string,
  documentBaseUri = typeof document === 'undefined' ? 'http://localhost/' : document.baseURI,
  appBaseUrl = import.meta.env.BASE_URL,
): string => {
  const source =
    typeof value === 'string'
      ? resolveImageSource(value.trim(), documentBaseUri, appBaseUrl)
      : null;
  return source ?? resolveImageSource(fallback.trim(), documentBaseUri, appBaseUrl) ?? fallback;
};

export const getWinterCrossStepHeaderImageFallback = (
  failedImageUrl: string,
  fallbackImageUrl: string,
): string | null => (failedImageUrl === fallbackImageUrl ? null : fallbackImageUrl);

export const WINTER_CROSS_STEP_THEME_METADATA: ThemeMetadata = {
  id: 'winter-cross-step-10',
  defaultCustomizationSettings: {},
  customizationOptions: [],
};
