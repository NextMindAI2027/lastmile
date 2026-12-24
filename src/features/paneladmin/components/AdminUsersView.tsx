import { useState } from 'react';
import type { AdminUser, AuthSession } from '../../../services/auth';
import type { PanelAdminToastType } from '../models/paneladmin.model';
import { paneladminService } from '../services/paneladmin.service';
import { errorMessage, formatDate, formatNumber, initialsOf, roleLabel } from '../utils/paneladmin.helpers';
import { AdminActivePill, AdminEmptyRow, AdminRatingValue } from './AdminTableParts';
import AdminUserEditorModal from './AdminUserEditorModal';
import AdminUserNotificationsModal from './AdminUserNotificationsModal';

type Props = {
  session: AuthSession;
  users: AdminUser[];
  query: string;
  loading: boolean;
  error: string | null;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
  onNotify: (message: string, type?: PanelAdminToastType) => void;
};

export default function AdminUsersView({
  session,
  users,
  query,
  loading,
  error,
  onQueryChange,
  onRefresh,
  onNotify,
}: Props) {
  const [editingUser, setEditingUser] = useState<AdminUser | null | undefined>(undefined);
  const [notificationUser, setNotificationUser] = useState<AdminUser | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const subtitle = loading
    ? 'Cargando usuarios...'
    : error
      ? 'Error al cargar usuarios'
      : `${formatNumber(users.length)} usuarios encontrados`;

  const closeEditor = () => setEditingUser(undefined);

  const handleSaved = () => {
    onRefresh();
  };

  const unblockCarrier = async (user: AdminUser) => {
    const confirmed = window.confirm(
      `¿Desbloquear a ${user.name}? Podrá volver a pujar por envíos.`,
    );
    if (!confirmed) return;
    setBusyUserId(user.id);
    try {
      await paneladminService.unblockCarrier(session, user.id);
      onNotify(`Transportador ${user.name} desbloqueado correctamente`, 'success');
      onRefresh();
    } catch (unblockError) {
      onNotify(
        errorMessage(unblockError, 'No fue posible desbloquear al transportador'),
        'error',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const toggleActive = async (user: AdminUser) => {
    if (user.id === session.user.id) {
      onNotify('No puedes desactivar tu propia cuenta', 'error');
      return;
    }
    if (user.is_active) {
      const confirmed = window.confirm(
        `¿Desactivar a ${user.name}? Sus sesiones se cerrarán y no podrá iniciar sesión hasta que se reactive.`,
      );
      if (!confirmed) return;
    }

    setBusyUserId(user.id);
    try {
      if (user.is_active) {
        await paneladminService.deactivateUser(session, user.id);
        onNotify('Usuario desactivado correctamente', 'success');
      } else {
        await paneladminService.updateUser(session, user.id, { is_active: true });
        onNotify('Usuario reactivado correctamente', 'success');
      }
      onRefresh();
    } catch (toggleError) {
      onNotify(errorMessage(toggleError, 'No fue posible actualizar el estado del usuario'), 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <>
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
            <button className="btn btn-primary" id="adminUsersCreate" type="button" onClick={() => setEditingUser(null)}>
              Nuevo usuario
            </button>
            <button className="btn btn-ghost" id="adminUsersRefresh" type="button" onClick={onRefresh}>Actualizar</button>
          </div>
        </div>
        <div className="admin-table-wrapper">
          <table className="admin-table admin-users-table">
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
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="adminUsersBody">
              {error ? (
                <AdminEmptyRow colSpan={9}>{error}</AdminEmptyRow>
              ) : loading && !users.length ? (
                <AdminEmptyRow colSpan={9}>Cargando usuarios...</AdminEmptyRow>
              ) : !users.length ? (
                <AdminEmptyRow colSpan={9}>No se encontraron usuarios</AdminEmptyRow>
              ) : users.map(user => {
                const isSelf = user.id === session.user.id;
                const isBusy = busyUserId === user.id;
                return (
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
                    <td>
                      <div className="admin-status-cell">
                        <AdminActivePill active={user.is_active} />
                        {user.bids_blocked && (
                          <span
                            className="admin-pill cancelada"
                            title={user.bids_blocked_reason || 'Bloqueado para pujar por envíos'}
                          >
                            Pujas bloqueadas
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="admin-muted">{formatDate(user.created_at)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          className="btn btn-ghost admin-action-btn"
                          type="button"
                          onClick={() => setEditingUser(user)}
                          disabled={isBusy}
                        >
                          Editar
                        </button>
                        <button
                          className="btn btn-ghost admin-action-btn admin-user-notifications-btn"
                          type="button"
                          data-user-notifications={user.id}
                          onClick={() => setNotificationUser(user)}
                          disabled={isBusy}
                          title={`Configurar notificaciones de ${user.name}`}
                        >
                          Notificaciones
                        </button>
                        {String(user.role).toLowerCase() === 'transportista' && user.bids_blocked && (
                          <button
                            className="btn btn-primary admin-action-btn"
                            type="button"
                            onClick={() => void unblockCarrier(user)}
                            disabled={isBusy}
                          >
                            {isBusy ? '...' : 'Desbloquear'}
                          </button>
                        )}
                        <button
                          className={`btn ${user.is_active ? 'btn-ghost' : 'btn-primary'} admin-action-btn`}
                          type="button"
                          onClick={() => void toggleActive(user)}
                          disabled={isBusy || isSelf}
                          title={isSelf ? 'No puedes cambiar tu propia cuenta' : undefined}
                        >
                          {isBusy ? '...' : user.is_active ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editingUser !== undefined && (
        <AdminUserEditorModal
          key={editingUser?.id || 'new-user'}
          session={session}
          user={editingUser}
          onClose={closeEditor}
          onSaved={handleSaved}
          onNotify={onNotify}
        />
      )}
      {notificationUser !== null && (
        <AdminUserNotificationsModal
          key={notificationUser.id}
          user={notificationUser}
          onClose={() => setNotificationUser(null)}
        />
      )}
    </>
  );
}
