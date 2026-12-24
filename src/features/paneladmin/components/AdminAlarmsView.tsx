import type { AdminSystemAlarm } from '../../../services/auth';
import { formatDateTime } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';

type Props = {
  items: AdminSystemAlarm[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
};

function priorityClass(priority: string): string {
  return priority
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function detailsText(details: Record<string, unknown> | null | undefined): string {
  if (!details || typeof details !== 'object') return '';
  const entries = Object.entries(details).filter(([, value]) => value !== null && value !== undefined && value !== '');
  if (!entries.length) return '';
  return entries
    .map(([key, value]) => {
      const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return `${key}: ${text}`;
    })
    .join(' · ');
}

export default function AdminAlarmsView({ items, loading, error, onRefresh }: Props) {
  const subtitle = loading
    ? 'Cargando alarmas del sistema...'
    : error
      ? 'Error al cargar las alarmas del sistema'
      : `${items.length} ${items.length === 1 ? 'alarma registrada' : 'alarmas registradas'}`;

  return (
    <div className="glass-card version-history-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">🚨</span>
            <span>Alarmas del sistema</span>
          </div>
          <div className="card-subtitle" id="adminAlarmsSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <button
            className="btn btn-ghost"
            id="adminAlarmsRefresh"
            type="button"
            onClick={onRefresh}
          >
            Actualizar
          </button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table admin-alarms-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Prioridad</th>
              <th>Alarma</th>
              <th>Descripción</th>
              <th>Envío</th>
              <th>Detalles</th>
            </tr>
          </thead>
          <tbody id="adminAlarmsBody">
            {error ? (
              <AdminEmptyRow colSpan={6}>{error}</AdminEmptyRow>
            ) : loading && !items.length ? (
              <AdminEmptyRow colSpan={6}>Cargando alarmas del sistema...</AdminEmptyRow>
            ) : !items.length ? (
              <AdminEmptyRow colSpan={6}>Sin alarmas registradas</AdminEmptyRow>
            ) : items.map(item => (
              <tr key={item.id}>
                <td className="admin-muted">{formatDateTime(item.created_at)}</td>
                <td>
                  <span className={`alarm-priority ${priorityClass(item.priority)}`}>{item.priority}</span>
                </td>
                <td>
                  <div className="version-history-title">{item.title}</div>
                  <span className="admin-muted">{item.alarm_type}</span>
                </td>
                <td>{item.description}</td>
                <td className="admin-mono">{item.shipment_code || (item.shipment_id ? item.shipment_id.slice(0, 8) : '—')}</td>
                <td className="admin-muted alarm-details-cell">{detailsText(item.details) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
