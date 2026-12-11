import type { MouseEvent } from 'react';

type BidConfirmationModalProps = {
  open: boolean;
  message: string;
  onClose: () => void;
};

export default function BidConfirmationModal({ open, message, onClose }: BidConfirmationModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="bidConfirmationOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bidConfirmationTitle"
      aria-hidden={open ? 'false' : 'true'}
      onClick={handleBackdrop}
    >
      <div className="modal bid-confirmation-modal">
        <div className="modal-body" style={{ textAlign: 'center', paddingTop: 32 }}>
          <div className="bid-confirmation-icon">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              width="48"
              height="48"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h3 id="bidConfirmationTitle" style={{ fontSize: '1.25rem', fontWeight: 700, margin: '16px 0 8px' }}>
            ¡Puja Enviada!
          </h3>
          <p id="bidConfirmationMessage" style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: 1.5 }}>
            {message}
          </p>
        </div>
        <div className="modal-footer" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary" id="bidConfirmationClose" type="button" onClick={onClose}>
            <span>Aceptar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
