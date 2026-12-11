import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

type SuccessModalProps = {
  code: string;
  deliveredAt: string;
  onClose: () => void;
};

export default function SuccessModal({ code, deliveredAt, onClose }: SuccessModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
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
    <div id="successModal" className="reception-modal-overlay active" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div
        className="reception-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reception-success-title"
        aria-describedby="reception-success-description"
      >
        <div className="reception-modal-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h3 id="reception-success-title">¡Recepción Confirmada!</h3>
        <p id="reception-success-description">
          La recepción fue registrada correctamente y el envío quedó marcado como ENTREGADO.
        </p>
        <div className="reception-modal-details">
          <div className="reception-modal-row">
            <span>Paquete</span>
            <strong className="package-id" id="successPackageCode">{code}</strong>
          </div>
          <div className="reception-modal-row">
            <span>Estado</span>
            <strong>ENTREGADO</strong>
          </div>
          <div className="reception-modal-row">
            <span>Hora de entrega</span>
            <strong id="successDeliveredAt">{deliveredAt}</strong>
          </div>
          <div className="reception-modal-row">
            <span>Firmas</span>
            <strong>3/3 ✓</strong>
          </div>
        </div>
        <button ref={closeButtonRef} type="button" className="reception-modal-button" id="modalCloseBtn" onClick={onClose}>
          Aceptar
        </button>
      </div>
    </div>,
    document.body,
  );
}
