import { useEffect, useState, type MouseEvent } from 'react';
import type { GridShipmentViewModel } from '../models/gridenvios.model';
import { ClockIcon, GridShipmentIcon, HeartIcon } from './GridShipmentIcon';

interface Props {
  item: GridShipmentViewModel;
  delay: number;
  favorite: boolean;
  onToggleFavorite: (item: GridShipmentViewModel) => void;
  onAction: (item: GridShipmentViewModel) => void;
  onOpen: (item: GridShipmentViewModel) => void;
}

export function GridShipmentCard({
  item,
  delay,
  favorite,
  onToggleFavorite,
  onAction,
  onOpen,
}: Props) {
  const [progressArmed, setProgressArmed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setProgressArmed(true), 150);
    return () => window.clearTimeout(timer);
  }, []);

  const stopAndRun = (action: () => void) => (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    action();
  };

  return (
    <div
      className="card"
      data-category={item.category}
      data-id={item.id}
      style={{ animationDelay: `${delay}ms` }}
      onClick={() => onOpen(item)}
    >
      <div className="card-image" style={{ background: item.gradient }}>
        <div className="card-image-bg">{item.emoji}</div>
        <div className="card-image-overlay" />
        <span className={`card-status ${item.statusClass}`}>
          <span className="status-dot" />
          <span>{item.status}</span>
        </span>
        <button
          type="button"
          className={`card-fav${favorite ? ' active' : ''}`}
          data-fav={item.id}
          aria-label="Favorito"
          aria-pressed={favorite}
          onClick={stopAndRun(() => onToggleFavorite(item))}
        >
          <HeartIcon filled={favorite} />
        </button>
        <div className="card-id-overlay">
          <span className="pkg-icon">📦</span>
          <span className="package-id">{item.code}</span>
        </div>
      </div>

      <div className="card-body">
        <div className="card-route">
          <span className="city">{item.route[0]}</span>
          <span className="arrow">→</span>
          <span className="city">{item.route[1]}</span>
        </div>
        <p className="card-desc">{item.description}</p>

        <div className="card-progress">
          <div className="progress-header">
            <span className="progress-label">{item.progressLabel}</span>
            <span className="progress-value">{item.progressPercent}%</span>
          </div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${item.statusClass}`}
              style={{ width: progressArmed ? `${item.progressPercent}%` : '0%' }}
              data-target={item.progressPercent}
            />
          </div>
        </div>

        <div className="card-meta">
          <span className="card-meta-item">
            <ClockIcon />
            <span>{item.lastActivityLabel}</span>
          </span>
          <span className="card-meta-separator" />
          <span className="card-meta-item">🚚 {item.transportLabel}</span>
        </div>

        <div className="card-footer">
          <div className="card-price">
            <span className="label">Flete</span>
            {item.priceLabel}
          </div>
          <div className="card-actions">
            {item.actions.map(action => (
              <button
                key={`${item.id}-${action.icon}-${action.label}`}
                type="button"
                className={`card-action-btn${action.primary ? ' primary' : ''}`}
                data-action={action.icon}
                onClick={stopAndRun(() => onAction(item))}
              >
                <GridShipmentIcon name={action.icon} />
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
