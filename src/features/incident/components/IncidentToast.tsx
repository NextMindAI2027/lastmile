import type { IncidentToastState } from '../models/incident.model';

export default function IncidentToast({ toast }: { toast: IncidentToastState | null }) {
  if (!toast) return null;
  return (
    <div
      className={`toast ${toast.type}${toast.visible ? ' show' : ''}`}
      id="incidentToast"
      role="status"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ width: 18, height: 18 }}
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span id="incidentToastMessage">{toast.message}</span>
    </div>
  );
}
