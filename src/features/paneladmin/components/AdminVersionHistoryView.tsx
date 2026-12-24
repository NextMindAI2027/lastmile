import type { AdminVersionHistoryItem } from '../../../services/auth';
import { APP_VERSION } from '../../../utils/version';
import { formatDateTime, formatNumber } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';

type Props = {
  items: AdminVersionHistoryItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
};

export default function AdminVersionHistoryView({ items, loading, error, onRefresh }: Props) {
  const totalChanges = items.reduce((sum, item) => sum + (item.changes?.length || 0), 0);
  const subtitle = loading
    ? 'Cargando historial de versiones...'
    : error
      ? 'Error al cargar el historial de versiones'
      : `${formatNumber(items.length)} versiones · ${formatNumber(totalChanges)} cambios registrados`;

  return (
    <div className="glass-card version-history-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">🕘</span>
            <span>Historial de versiones</span>
          </div>
          <div className="card-subtitle" id="adminVersionHistorySubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <span className="version-current-pill">
            Actual <strong>{APP_VERSION}</strong>
          </span>
          <button
            className="btn btn-ghost"
            id="adminVersionHistoryRefresh"
            type="button"
            onClick={onRefresh}
          >
            Actualizar
          </button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table version-history-table">
          <thead>
            <tr>
              <th>Versión</th>
              <th>Tipo</th>
              <th>Cambios</th>
              <th>Compilación</th>
              <th>Registrado</th>
            </tr>
          </thead>
          <tbody id="adminVersionHistoryBody">
            {error ? (
              <AdminEmptyRow colSpan={5}>{error}</AdminEmptyRow>
            ) : loading && !items.length ? (
              <AdminEmptyRow colSpan={5}>Cargando historial de versiones...</AdminEmptyRow>
            ) : !items.length ? (
              <AdminEmptyRow colSpan={5}>Sin versiones registradas</AdminEmptyRow>
            ) : items.map(item => {
              const changes = Array.isArray(item.changes) ? item.changes : [];
              const changeType = String(item.change_type || '').toLowerCase();
              return (
                <tr key={item.id}>
                  <td>
                    <div className="version-history-version-cell">
                      <span className="admin-mono version-history-version">{item.version}</span>
                      {item.version === APP_VERSION && (
                        <span className="version-current-tag">Actual</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`version-type ${changeType}`}>{item.change_type}</span>
                  </td>
                  <td className="version-changes-cell">
                    <div className="version-history-title">{item.title}</div>
                    {changes.length > 0 && (
                      <ul className="version-change-list">
                        {changes.map((change, index) => (
                          <li key={`${item.id}-${index}`}>{change}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="admin-muted">{item.build_date}</td>
                  <td className="admin-muted">{formatDateTime(item.created_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
