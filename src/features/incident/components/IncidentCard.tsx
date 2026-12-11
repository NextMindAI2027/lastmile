import type { ShipmentIncidentContextDto } from '../../../services/auth';
import { EMAIL_STATUS_LABELS } from '../models/incident.model';
import type { IncidentDto } from '../models/incident.model';
import { formatDateLabel, formatShortLocation } from '../utils/incident-utils';

type Props = {
  incident: IncidentDto;
  context: ShipmentIncidentContextDto | null;
  readOnly: boolean;
  onResend: (incidentId: string) => void;
  onView: (incidentId: string) => void;
};

export default function IncidentCard({ incident, context, readOnly, onResend, onView }: Props) {
  const emailLabel = EMAIL_STATUS_LABELS[incident.email_status] || incident.email_status;

  return (
    <div className={`incident-card severity-${incident.severity}`}>
      <div className="incident-card-header">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="incident-id">{incident.code}</div>
          <div className="incident-title">{incident.types.join(', ')}</div>
        </div>
        <span className={`severity-badge ${incident.severity}`}>{incident.severity_label}</span>
      </div>
      <div className="incident-meta">
        <span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          {formatDateLabel(new Date(incident.occurred_at))}
        </span>
        <span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
          Envío: {context?.code || incident.shipment_id}
        </span>
        <span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          GPS: {formatShortLocation(incident)}
        </span>
        {incident.incident_code ? (
          <span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="4 17 10 11 4 5" />
              <line x1="12" y1="19" x2="20" y2="19" />
            </svg>
            Código: {incident.incident_code}
          </span>
        ) : null}
        <span>✉ {emailLabel}</span>
      </div>
      <div className="incident-description">
        <strong style={{ color: 'var(--text)' }}>Destinatario:</strong> {context?.recipient_name || '-'}
        {' · '}
        <strong style={{ color: 'var(--text)' }}>Transportador:</strong>{' '}
        {context?.carrier_name || 'Sin asignar'}
        <br />
        <br />
        {incident.description}
        {incident.photo_attachment_id ? (
          <div className="incident-card-photo">📷 Fotografía adjunta</div>
        ) : null}
      </div>
      <div className="incident-actions">
        {readOnly ? null : (
          <button
            type="button"
            className="incident-action-btn alert"
            data-resend-incident={incident.id}
            onClick={() => onResend(incident.id)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
            Reenviar Email
          </button>
        )}
        <button
          type="button"
          className="incident-action-btn"
          data-view-incident={incident.id}
          onClick={() => onView(incident.id)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          Ver Detalles
        </button>
      </div>
    </div>
  );
}
