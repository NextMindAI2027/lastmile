import { useMemo, useState } from 'react';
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

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export default function AdminVersionHistoryView({ items, loading, error, onRefresh }: Props) {
  const [search, setSearch] = useState('');
  const normalizedSearch = normalizeSearchText(search.trim());
  const filteredItems = useMemo(() => {
    if (!normalizedSearch) return items;
    return items.filter(item => {
      const changes = Array.isArray(item.changes) ? item.changes : [];
      const searchable = normalizeSearchText([item.title, ...changes].join(' '));
      return searchable.includes(normalizedSearch);
    });
  }, [items, normalizedSearch]);
  const totalChanges = items.reduce((sum, item) => sum + (item.changes?.length || 0), 0);
  const filteredChanges = filteredItems.reduce(
    (sum, item) => sum + (item.changes?.length || 0),
    0,
  );
  const subtitle = loading
    ? 'Cargando historial de versiones...'
    : error
      ? 'Error al cargar el historial de versiones'
      : normalizedSearch
        ? `${formatNumber(filteredItems.length)} de ${formatNumber(items.length)} versiones · ${formatNumber(filteredChanges)} cambios coinciden`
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
          <input
            className="admin-search"
            id="adminVersionHistorySearch"
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Buscar en cambios..."
            aria-label="Buscar en la columna Cambios"
            autoComplete="off"
          />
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
            ) : !filteredItems.length ? (
              <AdminEmptyRow colSpan={5}>
                No hay versiones cuyos cambios coincidan con la búsqueda
              </AdminEmptyRow>
            ) : filteredItems.map(item => {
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
