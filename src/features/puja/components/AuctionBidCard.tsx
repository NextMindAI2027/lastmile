import type { CSSProperties } from 'react';
import type { PujaBid } from '../models/puja.model';
import { formatPrice } from '../utils/puja.utils';

type AuctionBidCardProps = {
  bid: PujaBid;
  best: boolean;
  preferred?: boolean;
  accepted: boolean;
  acceptDisabled: boolean;
  onAccept: (bid: PujaBid) => void;
  onOpenVehicles: (bid: PujaBid) => void;
  onOpenRanking: (bid: PujaBid) => void;
};

export default function AuctionBidCard({
  bid,
  best,
  preferred = false,
  accepted,
  acceptDisabled,
  onAccept,
  onOpenVehicles,
  onOpenRanking,
}: AuctionBidCardProps) {
  const cardStyle: CSSProperties | undefined = accepted
    ? { borderColor: 'rgba(16, 185, 129, 0.5)', background: 'rgba(16, 185, 129, 0.08)' }
    : undefined;
  const acceptStyle: CSSProperties | undefined = acceptDisabled
    ? { opacity: 0.5, pointerEvents: 'none' }
    : undefined;
  const rankingCount = bid.rankingCount ?? 0;
  const rankingAvg = bid.rankingAvg ?? 0;
  const hasRanking = rankingCount > 0;

  return (
    <div
      className={`bid-card${best ? ' best-bid' : ''}`}
      data-id={bid.id}
      data-price={bid.price}
      data-name={bid.name}
      data-delivery={bid.deliveryLabel}
      data-delivery-raw={bid.deliveryRaw}
      style={cardStyle}
    >
      {best && (
        <div className="best-badge">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
          MEJOR PUJA
        </div>
      )}

      <div className="bid-header">
        <div className="transporter-info">
          <div className="transporter-name">
            {preferred && (
              <span
                className="preferred-check"
                title="Puja del transportador preferente"
                aria-label="Transportador preferente"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            )}
            {bid.name}
          </div>
          <div className="transporter-meta">
            {bid.rating !== undefined && (
              <span className="rating">
                <svg viewBox="0 0 24 24">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                {bid.rating}
              </span>
            )}
            {bid.trips !== undefined && <span className="trips-count">{bid.trips} viajes</span>}
            {bid.verified && (
              <span
                className="blockchain-verified"
                title="Verificado"
                aria-label="Verificado"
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
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="bid-details">
        <div className="bid-price-row">
          <div className="bid-detail-item price">
            <span className="detail-icon">💵</span>
            <div className="detail-content">
              <span className="detail-label">Precio</span>
              <span className="detail-value">$ {formatPrice(bid.price)}</span>
            </div>
          </div>
          <button
            className="bid-ranking-btn"
            type="button"
            title="Ver cómo se calcula el ranking"
            onClick={() => onOpenRanking(bid)}
          >
            <span className="bid-ranking-label">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              Ranking
            </span>
            <strong className="bid-ranking-score">
              {hasRanking ? rankingAvg.toFixed(1) : '—'}
            </strong>
            <span className="bid-ranking-count">
              {hasRanking ? `${rankingCount} ${rankingCount === 1 ? 'entrega' : 'entregas'}` : 'Sin datos'}
            </span>
          </button>
        </div>
        <div className="bid-detail-item">
          <span className="detail-icon">⏱</span>
          <div className="detail-content">
            <span className="detail-label">Entrega</span>
            <span className="detail-value">{bid.deliveryLabel}</span>
          </div>
        </div>
        <div className="bid-detail-item">
          <span className="detail-icon">📅</span>
          <div className="detail-content">
            <span className="detail-label">Fecha y hora</span>
            <span className="detail-value">{bid.dateLabel ?? '---'}</span>
          </div>
        </div>
      </div>

      {bid.showNote && (bid.note ?? '').trim() !== '' && (
        <div className="bid-note">
          <span className="note-icon">📝</span>
          <span>
            <strong>Mensaje al remitente</strong>
            <br />
            {bid.note}
          </span>
        </div>
      )}

      {bid.services.length > 0 && (
        <div className="bid-note">
          <span className="note-icon">✨</span>
          <span>{bid.services.join(' · ')}</span>
        </div>
      )}

      <div className="bid-actions">
        <button
          className="bid-btn accept"
          data-action="accept"
          type="button"
          style={acceptStyle}
          disabled={acceptDisabled}
          onClick={() => onAccept(bid)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>ACEPTAR</span>
        </button>
        <button
          className="bid-btn profile"
          data-action="profile"
          type="button"
          onClick={() => onOpenVehicles(bid)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <span>VER VEHÍCULO</span>
        </button>
      </div>
    </div>
  );
}
