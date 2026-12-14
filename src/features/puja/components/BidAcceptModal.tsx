import type { MouseEvent } from 'react';
import type { PujaBid } from '../models/puja.model';
import { formatPrice } from '../utils/puja.utils';

type BidAcceptModalProps = {
  open: boolean;
  bid: PujaBid | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function BidAcceptModal({
  open,
  bid,
  onConfirm,
  onCancel,
}: BidAcceptModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onCancel();
  };

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="modalOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bidAcceptTitle"
      aria-hidden={open ? 'false' : 'true'}
      onClick={handleBackdrop}
    >
      <div className="modal">
        <div className="modal-icon">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h3 id="bidAcceptTitle">¿Aceptar esta puja?</h3>
        <p>Al aceptar, el transportista será asignado automáticamente y se generará el código QR de confirmación.</p>
        <div className="modal-details">
          <div className="modal-detail-row">
            <span className="label">Transportista</span>
            <span className="value" id="modalTransporter">
              {bid?.name ?? '—'}
            </span>
          </div>
          <div className="modal-detail-row">
            <span className="label">Precio acordado</span>
            <span className="value highlight" id="modalPrice">
              {bid ? `$ ${formatPrice(bid.price)}` : '—'}
            </span>
          </div>
          <div className="modal-detail-row">
            <span className="label">Entrega estimada</span>
            <span className="value" id="modalDelivery">
              {bid?.deliveryLabel ?? '—'}
            </span>
          </div>
        </div>
        <div className="modal-actions">
          <button className="modal-btn cancel" id="modalCancel" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button
            className="modal-btn confirm"
            id="modalConfirm"
            type="button"
            onClick={onConfirm}
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
