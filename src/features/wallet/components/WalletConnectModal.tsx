import { useEffect, useRef } from 'react';
import WalletQrCode from './WalletQrCode';

type WalletConnectModalProps = {
  open: boolean;
  onClose: () => void;
  onCopyLink: () => void;
};

export default function WalletConnectModal({ open, onClose, onCopyLink }: WalletConnectModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    if (open) {
      overlay.removeAttribute('inert');
    } else {
      overlay.setAttribute('inert', '');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, open]);

  return (
    <div
      ref={overlayRef}
      className={`modal-overlay${open ? ' active' : ''}`}
      id="wcModal"
      aria-hidden={!open}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="wcModalTitle">
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-header-icon">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c1.66 0 3-4.03 3-9s-1.34-9-3-9m0 18c-1.66 0-3-4.03-3-9s1.34-9 3-9m-9 9a9 9 0 0 1 9-9" />
              </svg>
            </div>
            <div className="modal-header-text">
              <h3 id="wcModalTitle">WalletConnect</h3>
              <p>Escanea con tu wallet móvil</p>
            </div>
          </div>
          <button type="button" className="modal-close" id="wcModalClose" aria-label="Cerrar" onClick={onClose}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <div className="qr-container">
            <WalletQrCode />
            <div className="qr-center-logo" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c1.66 0 3-4.03 3-9s-1.34-9-3-9m0 18c-1.66 0-3-4.03-3-9s1.34-9 3-9m-9 9a9 9 0 0 1 9-9" />
              </svg>
            </div>
          </div>

          <div className="modal-instructions">
            <div className="modal-instruction">
              <span className="step-num">1</span>
              <span>Abre tu wallet móvil (MetaMask, Trust, Rainbow, etc.)</span>
            </div>
            <div className="modal-instruction">
              <span className="step-num">2</span>
              <span>Busca la opción "WalletConnect" o "Escanear QR"</span>
            </div>
            <div className="modal-instruction">
              <span className="step-num">3</span>
              <span>Escanea este código QR y confirma la conexión</span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="modal-footer-btn" id="copyWcLink" onClick={onCopyLink}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Copiar enlace de conexión</span>
          </button>
        </div>
      </div>
    </div>
  );
}
