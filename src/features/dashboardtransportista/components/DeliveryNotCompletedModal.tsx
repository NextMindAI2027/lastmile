import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

type Props = {
  title?: string;
  message?: string;
  onClose: () => void;
};

const DEFAULT_TITLE = 'Recepción pendiente';
const DEFAULT_MESSAGE = 'No se ha terminado el proceso de recepción del envío.';

export default function DeliveryNotCompletedModal({
  title = DEFAULT_TITLE,
  message = DEFAULT_MESSAGE,
  onClose,
}: Props) {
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
      className="modal-overlay active"
      id="deliveryNotCompletedOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deliveryNotCompletedTitle"
      aria-hidden="false"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal delivery-warning-modal">
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-header-icon">⚠️</div>
            <div className="modal-header-text">
              <h3 id="deliveryNotCompletedTitle">{title}</h3>
            </div>
          </div>
          <button className="modal-close" id="deliveryNotCompletedClose" type="button" aria-label="Cerrar" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <div className="modal-body delivery-warning-body">
          <p className="delivery-warning-message" id="deliveryNotCompletedMessage">{message}</p>
        </div>
        <div className="delivery-warning-footer">
          <button ref={closeRef} className="primary-cta" id="deliveryNotCompletedAccept" type="button" onClick={onClose}>
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
