import type { AdminUser } from '../../../services/auth';
import { formatDate, formatNumber, initialsOf, roleLabel } from '../utils/paneladmin.helpers';
import { AdminActivePill, AdminEmptyRow, AdminRatingValue } from './AdminTableParts';

type Props = {
  users: AdminUser[];
  query: string;
  loading: boolean;
  error: string | null;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
};

export default function AdminUsersView({
  users,
  query,
  loading,
  error,
  onQueryChange,
  onRefresh,
}: Props) {
  const subtitle = loading
    ? 'Cargando usuarios...'
    : error
      ? 'Error al cargar usuarios'
      : `${formatNumber(users.length)} usuarios encontrados`;

  return (
    <div className="glass-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">👥</span>
            <span>Usuarios registrados</span>
          </div>
          <div className="card-subtitle" id="adminUsersSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <input
            className="admin-search"
            id="adminUserSearch"
            type="search"
            placeholder="Buscar por nombre, email o empresa"
            autoComplete="off"
            value={query}
            onChange={event => onQueryChange(event.target.value)}
          />
          <button className="btn btn-ghost" id="adminUsersRefresh" type="button" onClick={onRefresh}>Actualizar</button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Email</th>
              <th>Rol</th>
              <th>Empresa</th>
              <th>Ciudad</th>
              <th>Rating</th>
              <th>Estado</th>
              <th>Registro</th>
            </tr>
          </thead>
          <tbody id="adminUsersBody">
            {error ? (
              <AdminEmptyRow colSpan={8}>{error}</AdminEmptyRow>
            ) : loading && !users.length ? (
              <AdminEmptyRow colSpan={8}>Cargando usuarios...</AdminEmptyRow>
            ) : !users.length ? (
              <AdminEmptyRow colSpan={8}>No se encontraron usuarios</AdminEmptyRow>
            ) : users.map(user => (
              <tr key={user.id}>
                <td>
                  <div className="node-name-cell">
                    <div className="user-avatar" style={{ width: 30, height: 30, fontSize: '0.68rem' }}>
                      {initialsOf(user.name)}
                    </div>
                    <span className="admin-strong">{user.name}</span>
                  </div>
                </td>
                <td className="admin-muted" title={user.email}>
                  <span className="admin-ellipsis">{user.email}</span>
                </td>
                <td><span className="admin-role">{roleLabel(user.role)}</span></td>
                <td className="admin-muted" title={user.company || '—'}>
                  <span className="admin-ellipsis-sm">{user.company || '—'}</span>
                </td>
                <td className="admin-muted" title={user.city || '—'}>
                  <span className="admin-ellipsis-sm">{user.city || '—'}</span>
                </td>
                <td><AdminRatingValue average={user.rating_avg} count={user.rating_count} /></td>
                <td><AdminActivePill active={user.is_active} /></td>
                <td className="admin-muted">{formatDate(user.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
