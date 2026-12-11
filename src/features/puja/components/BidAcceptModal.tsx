import type { MouseEvent } from 'react';
import type { PujaBid } from '../models/puja.model';
import { formatPrice } from '../utils/puja.utils';

type BidAcceptModalProps = {
  open: boolean;
  bid: PujaBid | null;
  promiseMismatch: boolean;
  promiseAccepted: boolean;
  onAcceptPromise: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function BidAcceptModal({
  open,
  bid,
  promiseMismatch,
  promiseAccepted,
  onAcceptPromise,
  onConfirm,
  onCancel,
}: BidAcceptModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onCancel();
  };
  const confirmDisabled = promiseMismatch && !promiseAccepted;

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
        <div className="delivery-promise-warning" id="deliveryPromiseWarning" role="alert" hidden={!promiseMismatch}>
          <p className="delivery-promise-message">
            La promesa de entrega del Transportador no coincide en la fecha y hora deseadas, ¿desea aceptar la puja de
            todas formas?
          </p>
          <button
            type="button"
            className="delivery-promise-btn"
            id="acceptDeliveryPromiseBtn"
            disabled={promiseAccepted}
            onClick={onAcceptPromise}
          >
            Acepta promesa de entrega del transportador
          </button>
        </div>
        <div className="modal-actions">
          <button className="modal-btn cancel" id="modalCancel" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button
            className="modal-btn confirm"
            id="modalConfirm"
            type="button"
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
