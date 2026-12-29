import { describe, expect, it } from 'vitest';

import {
  getWinterCrossStepHeaderImageFallback,
  resolveWinterCrossStepImage,
  WINTER_CROSS_STEP_EMBLEM_IMAGE,
} from './settings';

describe('winter cross step image settings', () => {
  it('resolves default and custom image paths for a file-based desktop base', () => {
    const fileBase = 'file:///C:/CherryPlay/CherryPlayList/dist/index.html';
    const appBaseUrl = new URL('./', fileBase);
    const defaultImageUrl = new URL(WINTER_CROSS_STEP_EMBLEM_IMAGE.slice(1), appBaseUrl).href;

    expect(resolveWinterCrossStepImage('', WINTER_CROSS_STEP_EMBLEM_IMAGE, fileBase, './')).toBe(
      defaultImageUrl,
    );
    expect(
      resolveWinterCrossStepImage(
        '/images/custom.png',
        WINTER_CROSS_STEP_EMBLEM_IMAGE,
        fileBase,
        './',
      ),
    ).toBe(new URL('images/custom.png', appBaseUrl).href);
    expect(
      resolveWinterCrossStepImage(
        'images/custom.png',
        WINTER_CROSS_STEP_EMBLEM_IMAGE,
        fileBase,
        './',
      ),
    ).toBe(new URL('images/custom.png', appBaseUrl).href);
  });

  it('rejects protocol-relative and unsafe image URLs and resolves the default fallback', () => {
    const fileBase = 'file:///C:/CherryPlay/CherryPlayList/dist/index.html';
    const defaultImageUrl = new URL(
      WINTER_CROSS_STEP_EMBLEM_IMAGE.slice(1),
      new URL('./', fileBase),
    ).href;

    expect(
      resolveWinterCrossStepImage(
        '//example.com/image.png',
        WINTER_CROSS_STEP_EMBLEM_IMAGE,
        fileBase,
        './',
      ),
    ).toBe(defaultImageUrl);
    expect(
      resolveWinterCrossStepImage(
        'javascript:alert(1)',
        WINTER_CROSS_STEP_EMBLEM_IMAGE,
        fileBase,
        './',
      ),
    ).toBe(defaultImageUrl);
    expect(
      resolveWinterCrossStepImage('../outside.png', WINTER_CROSS_STEP_EMBLEM_IMAGE, fileBase, './'),
    ).toBe(defaultImageUrl);
  });

  it('resolves public image paths from the web origin on a deep route', () => {
    const deepRouteBase = 'https://festival.example/party/abc';

    expect(
      resolveWinterCrossStepImage(
        '/images/custom.png',
        WINTER_CROSS_STEP_EMBLEM_IMAGE,
        deepRouteBase,
        '/',
      ),
    ).toBe('https://festival.example/images/custom.png');
  });

  it('uses the festival emblem for a failed custom image without retrying a failed fallback', () => {
    const fallbackImageUrl =
      'file:///C:/CherryPlay/CherryPlayList/dist/images/winter-cross-step-emblem.png';

    expect(
      getWinterCrossStepHeaderImageFallback('https://example.com/missing.png', fallbackImageUrl),
    ).toBe(fallbackImageUrl);
    expect(getWinterCrossStepHeaderImageFallback(fallbackImageUrl, fallbackImageUrl)).toBeNull();
  });
});
