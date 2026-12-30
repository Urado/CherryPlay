import { ensureQrContrast } from './ensureQrContrast';
import { usePartyQrCode, type PartyQrCodeProps } from './usePartyQrCode';

export type { PartyQrCodeProps } from './usePartyQrCode';

export const PartyQrCode = (props: PartyQrCodeProps) => {
  const { title, style, titleImageSrc } = props;
  const { containerRef, ready, error, colors, handleDownload } = usePartyQrCode(props);
  return (
    <div className="party-qr-code" data-qr-frame={style.frame}>
      <div
        className="party-qr-code-card"
        style={{ backgroundColor: colors.background, borderColor: style.accent }}
      >
        <h1 className="party-qr-code-title" style={{ color: colors.foreground }}>
          {titleImageSrc ? (
            <img className="party-qr-code-title-image" src={titleImageSrc} alt={title} />
          ) : (
            title
          )}
        </h1>
        <div className="party-qr-code-preview" style={{ backgroundColor: colors.background }}>
          <div
            ref={containerRef}
            className="party-qr-code-canvas"
            aria-label={`QR-код: ${title}`}
            aria-busy={!ready && !error}
            role="img"
          />
          {!ready && !error && (
            <div className="party-qr-code-loading" role="status">
              <span className="party-qr-code-spinner" aria-hidden="true" />
              <span>Готовим QR-код для «{title}»…</span>
            </div>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      <button
        type="button"
        className="party-qr-code-download"
        onClick={() => void handleDownload()}
        disabled={!ready}
        style={{
          backgroundColor: style.accent,
          color: ensureQrContrast(colors.foreground, style.accent).foreground,
        }}
      >
        Скачать PNG
      </button>
    </div>
  );
};
