import type { AdminEvent } from '../../../services/auth';
import { formatDateTime, formatNumber, roleLabel } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';

type Props = {
  events: AdminEvent[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
};

export default function AdminTransactionsView({ events, loading, error, onRefresh }: Props) {
  const subtitle = loading
    ? 'Cargando transacciones...'
    : error
      ? 'Error al cargar transacciones'
      : `${formatNumber(events.length)} eventos recientes · event_store`;

  return (
    <div className="glass-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">🔗</span>
            <span>Transacciones</span>
          </div>
          <div className="card-subtitle" id="adminEventsSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <button className="btn btn-ghost" id="adminEventsRefresh" type="button" onClick={onRefresh}>Actualizar</button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Evento</th>
              <th>Agregado</th>
              <th>Actor</th>
              <th>Versión</th>
              <th>Fecha</th>
            </tr>
          </thead>
          <tbody id="adminEventsBody">
            {error ? (
              <AdminEmptyRow colSpan={5}>{error}</AdminEmptyRow>
            ) : loading && !events.length ? (
              <AdminEmptyRow colSpan={5}>Cargando transacciones...</AdminEmptyRow>
            ) : !events.length ? (
              <AdminEmptyRow colSpan={5}>Sin eventos registrados</AdminEmptyRow>
            ) : events.map(event => (
              <tr key={event.id} title={JSON.stringify(event.payload || {}).slice(0, 220)}>
                <td><span className="admin-strong">{event.event_type}</span></td>
                <td className="admin-muted">
                  {event.aggregate_type} <span className="admin-mono">#{String(event.aggregate_id).slice(0, 8)}</span>
                </td>
                <td className="admin-muted">
                  {event.actor_name || event.actor_id}
                  {event.actor_role ? ` · ${roleLabel(event.actor_role)}` : ''}
                </td>
                <td><span className="admin-pill neutral">v{formatNumber(event.version)}</span></td>
                <td className="admin-muted">{formatDateTime(event.occurred_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
