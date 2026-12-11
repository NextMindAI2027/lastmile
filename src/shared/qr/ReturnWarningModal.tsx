import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './return-qr.css';

type Props = {
  title: string;
  message: string;
  onClose: () => void;
};

export default function ReturnWarningModal({ title, message, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-overlay active return-warning-overlay"
      id="returnWarningOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="returnWarningTitle"
      aria-hidden="false"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal return-warning-modal">
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-header-icon" aria-hidden="true">⚠️</div>
            <div className="modal-header-text">
              <h3 id="returnWarningTitle">{title}</h3>
            </div>
          </div>
          <button
            className="modal-close"
            id="returnWarningClose"
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="modal-body return-warning-body">
          <p className="return-warning-message" id="returnWarningMessage">{message}</p>
        </div>
        <div className="return-warning-footer">
          <button
            ref={closeRef}
            className="mini-btn primary return-warning-accept"
            id="returnWarningAccept"
            type="button"
            onClick={onClose}
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
