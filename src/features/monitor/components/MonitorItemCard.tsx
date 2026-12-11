import type { MonitorItem } from '../models/monitor.model';
import MonitorActionIcon from './MonitorActionIcon';

interface MonitorItemCardProps {
  item: MonitorItem;
  index: number;
  leaving: boolean;
  progressReady: boolean;
  onOpen: (code: string) => void;
  onAction: (code: string) => void;
}

export default function MonitorItemCard({
  item,
  index,
  leaving,
  progressReady,
  onOpen,
  onAction,
}: MonitorItemCardProps) {
  return (
    <div
      className={`content-item${leaving ? ' leaving' : ''}`}
      data-category={item.category}
      data-id={item.id}
      style={{ animationDelay: `${index * 50}ms` }}
      onClick={() => onOpen(item.code)}
    >
      <div className="item-header">
        <div className="item-id-group">
          <div className={`item-icon ${item.iconClass}`}>{item.icon}</div>
          <div className="item-id-text">
            <div className="item-id">
              {item.title} <span className="package-id pkg-code">{item.code}</span>
            </div>
            <div className="item-route">
              <span>{item.route[0]}</span>
              <span className="arrow">→</span>
              <span>{item.route[1]}</span>
            </div>
          </div>
        </div>
        <span className={`item-status ${item.statusClass}`}>
          <span className="status-dot" />
          <span>{item.status}</span>
        </span>
      </div>

      <div className="item-body">
        {item.details.map(detail => (
          <div className="item-detail" key={detail.label}>
            <div className="item-detail-header">
              <span className="detail-icon">{detail.icon}</span>
              <span className="detail-label">{detail.label}</span>
            </div>
            <span className={detail.tone ? `detail-value ${detail.tone}` : 'detail-value'}>{detail.value}</span>
          </div>
        ))}
      </div>

      <div className="item-progress">
        <div className="progress-header">
          <span className="progress-label">{item.progress.label}</span>
          <span className="progress-value">{item.progress.value}%</span>
        </div>
        <div className="progress-bar">
          <div
            className={`progress-fill ${item.progress.category}`}
            style={{ width: `${progressReady ? item.progress.value : 0}%` }}
            data-target={item.progress.value}
          />
        </div>
      </div>

      <div className="item-footer">
        <div className="item-meta">
          <span className="item-meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{item.meta.time}</span>
          </span>
          <span
            className="item-meta-item"
            style={{ fontFamily: "'SF Mono', Monaco, monospace", color: 'var(--primary-light)' }}
          >
            {item.meta.hash}
          </span>
        </div>
        <div className="item-actions">
          {item.actions.map(action => (
            <button
              key={action.label}
              type="button"
              className={`item-action-btn${action.primary ? ' primary' : ''}`}
              data-action={action.icon}
              onClick={event => {
                event.stopPropagation();
                onAction(item.code);
              }}
            >
              <MonitorActionIcon name={action.icon} />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
