import QRCodeStyling, { type DotType } from 'qr-code-styling';
import { useEffect, useRef, useState } from 'react';

import type { PartyQrStyle } from '../../themes';

import { ensureQrContrast } from './ensureQrContrast';

const createEmptyCenterImage = (background: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="${background}"/></svg>`,
  )}`;

const createRoundedImage = (source: string, removeWhiteMatte: boolean): Promise<string> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('Logo image has no dimensions.'));
        return;
      }

      const size = 256;
      const radius = size * 0.18;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');

      if (!context) {
        reject(new Error('Canvas is unavailable.'));
        return;
      }

      try {
        context.beginPath();
        context.moveTo(radius, 0);
        context.arcTo(size, 0, size, size, radius);
        context.arcTo(size, size, 0, size, radius);
        context.arcTo(0, size, 0, 0, radius);
        context.arcTo(0, 0, size, 0, radius);
        context.closePath();
        context.clip();

        const padding = size * 0.08;
        const availableSize = size - padding * 2;
        const scale = Math.min(
          availableSize / image.naturalWidth,
          availableSize / image.naturalHeight,
        );
        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;
        const x = (size - width) / 2;
        const y = (size - height) / 2;
        context.drawImage(image, x, y, width, height);

        if (removeWhiteMatte) {
          const pixels = context.getImageData(0, 0, size, size);
          for (let index = 0; index < pixels.data.length; index += 4) {
            if (
              pixels.data[index] >= 245 &&
              pixels.data[index + 1] >= 245 &&
              pixels.data[index + 2] >= 245
            ) {
              pixels.data[index + 3] = 0;
            }
          }
          context.putImageData(pixels, 0, 0);
        }

        resolve(canvas.toDataURL('image/png'));
      } catch {
        reject(new Error('Logo image could not be processed.'));
      }
    };
    image.onerror = () => reject(new Error('Logo image could not be loaded.'));
    image.src = source;
  });

const DOT_TYPE_BY_FRAME: Record<string, DotType> = {
  neon: 'classy-rounded',
  petal: 'dots',
  deco: 'classy',
  simple: 'rounded',
  spring: 'extra-rounded',
};

export interface PartyQrCodeProps {
  value: string;
  title: string;
  style: PartyQrStyle;
  logoSrc?: string;
  logoSize?: number;
  titleImageSrc?: string;
  removeWhiteMatte?: boolean;
}

export const usePartyQrCode = ({
  value,
  title,
  style,
  logoSrc,
  logoSize = 0.2,
  removeWhiteMatte = false,
}: PartyQrCodeProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const qrCodeRef = useRef<QRCodeStyling | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const colors = ensureQrContrast(style.foreground, style.background);
  const functionalAccent = ensureQrContrast(style.accent, colors.background).foreground;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    setReady(false);
    setError(null);
    container.replaceChildren();

    let qrCode: QRCodeStyling | null = null;
    const renderQr = async (image: string) => {
      if (cancelled) return false;
      container.replaceChildren();
      const instance = new QRCodeStyling({
        width: 640,
        height: 640,
        margin: 64,
        data: value,
        image,
        qrOptions: { errorCorrectionLevel: 'H' },
        imageOptions: {
          hideBackgroundDots: true,
          imageSize: logoSize,
          crossOrigin: 'anonymous',
        },
        dotsOptions: {
          type: DOT_TYPE_BY_FRAME[style.frame] ?? 'rounded',
          color: colors.foreground,
        },
        cornersSquareOptions: { type: 'extra-rounded', color: functionalAccent },
        cornersDotOptions: { type: 'dot', color: functionalAccent },
        backgroundOptions: { color: colors.background },
      });

      qrCode = instance;
      qrCodeRef.current = instance;
      instance.append(container);
      if (cancelled) return false;
      if (!(await instance.getRawData('png'))) throw new Error('QR image is empty.');
      if (cancelled) return false;
      return true;
    };

    const createQrCode = async () => {
      let image = createEmptyCenterImage(colors.background);

      try {
        image = logoSrc ? await createRoundedImage(logoSrc, removeWhiteMatte) : image;
        if (cancelled) return;
        if ((await renderQr(image)) && !cancelled) setReady(true);
      } catch {
        if (cancelled) return;

        try {
          if ((await renderQr(createEmptyCenterImage(colors.background))) && !cancelled)
            setReady(true);
          else if (!cancelled) setError('Не удалось создать QR-код.');
        } catch {
          if (!cancelled) setError('Не удалось создать QR-код.');
        }
      }
    };

    void createQrCode();

    return () => {
      cancelled = true;
      container.replaceChildren();
      if (qrCodeRef.current === qrCode) qrCodeRef.current = null;
    };
  }, [
    value,
    logoSrc,
    logoSize,
    removeWhiteMatte,
    style.frame,
    style.accent,
    functionalAccent,
    colors.foreground,
    colors.background,
  ]);

  const handleDownload = async () => {
    const qrCode = qrCodeRef.current;
    if (!qrCode || !ready) return;

    try {
      await qrCode.download({ name: getFileName(title), extension: 'png' });
    } catch {
      setError('Не удалось скачать QR-код.');
    }
  };

  return { containerRef, ready, error, colors, handleDownload };
};

const getFileName = (title: string) =>
  `party-qr-${
    title
      .trim()
      .replace(/[^\p{L}\p{N}-]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'code'
  }`;
