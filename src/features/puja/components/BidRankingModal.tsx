import type { MouseEvent } from 'react';
import type { PujaBid } from '../models/puja.model';

type BidRankingModalProps = {
  open: boolean;
  bid: PujaBid | null;
  onClose: () => void;
};

export default function BidRankingModal({ open, bid, onClose }: BidRankingModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const rankingCount = bid?.rankingCount ?? 0;
  const rankingAvg = bid?.rankingAvg ?? 0;
  const hasRanking = rankingCount > 0;

  return (
    <div
      className={`modal-overlay ranking-modal-overlay${open ? ' active' : ''}`}
      id="rankingModalOverlay"
      onClick={handleBackdrop}
    >
      <div className="modal ranking-modal" role="dialog" aria-modal="true" aria-labelledby="rankingModalTitle">
        <div className="ranking-modal-header">
          <div className="ranking-modal-heading">
            <span className="ranking-modal-eyebrow">Ranking</span>
            <h3 id="rankingModalTitle">Ranking del transportador</h3>
            <p className="ranking-modal-subtitle">{bid?.name ?? '—'}</p>
          </div>
          <button
            className="ranking-modal-close"
            id="rankingModalClose"
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
          >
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

        <div className="ranking-modal-body">
          <div className={`ranking-score${hasRanking ? '' : ' empty'}`}>
            <span className="ranking-score-star" aria-hidden="true">★</span>
            <span className="ranking-score-value">{hasRanking ? rankingAvg.toFixed(1) : '—'}</span>
            <span className="ranking-score-max">/ 5</span>
          </div>
          <p className="ranking-score-count">
            {hasRanking
              ? `${rankingCount} ${rankingCount === 1 ? 'entrega calificada' : 'entregas calificadas'} en los últimos 30 días`
              : 'Sin entregas calificadas en los últimos 30 días'}
          </p>

          <div className="ranking-explanation">
            <h4>¿Cómo se calcula el ranking?</h4>
            <p>
              El ranking es el promedio de las calificaciones que recibió el transportador por sus
              entregas durante los últimos 30 días.
            </p>
            <ul>
              <li>Cada entrega se califica de 1 a 5 en puntualidad, estado del paquete y comunicación.</li>
              <li>El puntaje de cada entrega es el promedio de esos tres criterios.</li>
              <li>El ranking final es el promedio de todos los puntajes del período.</li>
            </ul>
            <p className="ranking-formula">
              Ranking = promedio de (puntualidad + estado del paquete + comunicación) / 3
            </p>
          </div>
        </div>

        <div className="ranking-modal-footer">
          <button className="modal-btn cancel" type="button" onClick={onClose}>
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
