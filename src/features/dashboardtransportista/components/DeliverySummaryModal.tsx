import { useEffect } from 'react';
import type { DeliverySummaryData } from '../models/dashboardtransportista.model';
import { formatDate, formatDuration } from '../utils/dashboardtransportista.helpers';
import { CloseIcon } from './icons';

type Props = {
  data: DeliverySummaryData;
  comment: string;
  onCommentChange: (value: string) => void;
  onClose: () => void;
};

export default function DeliverySummaryModal({ data, comment, onCommentChange, onClose }: Props) {
  useEffect(() => {
    document.body.classList.add('delivery-summary-open');
    return () => document.body.classList.remove('delivery-summary-open');
  }, []);

  const hasEstimate = data.estimatedSeconds != null;
  const hasDifference = data.differenceSeconds != null;
  let diffClass = '';
  let diffText = '---';
  if (hasDifference) {
    if (Number(data.differenceSeconds) > 0) {
      diffText = `${formatDuration(data.differenceSeconds)} más`;
      diffClass = 'is-over';
    } else if (Number(data.differenceSeconds) < 0) {
      diffText = `${formatDuration(Math.abs(Number(data.differenceSeconds)))} menos`;
      diffClass = 'is-under';
    } else {
      diffText = 'Sin diferencia';
      diffClass = 'is-equal';
    }
  }

  return (
    <div
      className="modal-overlay active"
      id="deliverySummaryOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deliverySummaryTitle"
      aria-hidden="false"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal delivery-summary-modal">
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-header-icon">✅</div>
            <div className="modal-header-text">
              <h3 id="deliverySummaryTitle">Entrega completada</h3>
              <p id="deliverySummarySubtitle">{data.code ? `Envío ${data.code}` : 'Tiempos de la entrega'}</p>
            </div>
          </div>
          <button className="modal-close" id="deliverySummaryClose" type="button" aria-label="Cerrar" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <div className="modal-body delivery-summary-body">
          <dl className="delivery-summary-grid">
            <div>
              <dt>Fecha y hora de recogida</dt>
              <dd id="deliverySummaryPickup">{formatDate(data.pickedUpAt)}</dd>
            </div>
            <div>
              <dt>Fecha y hora de entrega</dt>
              <dd id="deliverySummaryDelivery">{formatDate(data.deliveredAt)}</dd>
            </div>
            <div>
              <dt>Tiempo transcurrido</dt>
              <dd id="deliverySummaryElapsed">
                {data.elapsedSeconds != null ? formatDuration(data.elapsedSeconds) : 'No disponible'}
              </dd>
            </div>
            {hasEstimate ? (
              <div id="deliverySummaryEstimateRow">
                <dt>Estimación del transportador</dt>
                <dd id="deliverySummaryEstimate">{formatDuration(data.estimatedSeconds)}</dd>
              </div>
            ) : null}
            {hasDifference ? (
              <div id="deliverySummaryDiffRow">
                <dt>Diferencia con la estimación</dt>
                <dd id="deliverySummaryDiff" className={diffClass || undefined}>{diffText}</dd>
              </div>
            ) : null}
          </dl>
          <label className="delivery-summary-comment-label" htmlFor="deliverySummaryComment">Comentario (opcional)</label>
          <textarea
            className="delivery-summary-comment"
            id="deliverySummaryComment"
            rows={3}
            maxLength={1000}
            placeholder="Agrega un comentario sobre la entrega."
            value={comment}
            onChange={event => onCommentChange(event.target.value)}
          />
        </div>
        <div className="delivery-summary-footer">
          <button className="primary-cta" id="deliverySummaryAccept" type="button" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
