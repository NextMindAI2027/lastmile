import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AdminUser, AuthSession } from '../../../services/auth';
import type { PanelAdminParticipant } from '../models/paneladmin.model';
import { paneladminService } from '../services/paneladmin.service';
import {
  errorMessage,
  formatDateTime,
  formatNumber,
  initialsOf,
  roleLabel,
} from '../utils/paneladmin.helpers';

type Props = {
  session: AuthSession;
  participant: PanelAdminParticipant;
  onClose: () => void;
};

function usageLabel(value: string | null | undefined): string {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'personal') return 'Personal';
  if (normalized === 'empresa' || normalized === 'business') return 'Empresa';
  return value || 'No registrado';
}

export default function AdminUserInfoModal({ session, participant, onClose }: Props) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(Boolean(participant.id));
  const [error, setError] = useState<string | null>(null);

  const mounted = useRef(true);
  const request = useRef(0);

  const loadUser = useCallback(async () => {
    if (!participant.id) {
      setLoading(false);
      return;
    }
    const requestId = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const data = await paneladminService.getUser(session, participant.id);
      if (!mounted.current || requestId !== request.current) return;
      setUser(data);
    } catch (loadError) {
      if (!mounted.current || requestId !== request.current) return;
      setUser(null);
      setError(errorMessage(loadError, 'No fue posible cargar la información del usuario'));
    } finally {
      if (mounted.current && requestId === request.current) setLoading(false);
    }
  }, [participant.id, session]);

  useEffect(() => {
    mounted.current = true;
    void loadUser();
    return () => {
      mounted.current = false;
    };
  }, [loadUser]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const displayName = user?.name || participant.name || 'Usuario sin asignar';
  const displayEmail = user?.email || participant.email || '';
  const displayRole = user?.role || participant.role;

  return createPortal(
    <div
      className="admin-user-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminUserInfoTitle"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="admin-user-modal">
        <div className="admin-user-header">
          <div className={`admin-user-avatar ${participant.role}`} aria-hidden="true">
            {initialsOf(displayName)}
          </div>
          <div className="admin-user-header-text">
            <h3 id="adminUserInfoTitle">Información del {roleLabel(participant.role).toLowerCase()}</h3>
            <div className="admin-user-header-sub">{displayName}</div>
            <div className="admin-user-header-meta">
              <span className={`admin-user-role ${participant.role}`}>{roleLabel(participant.role)}</span>
              {user && (
                <span className={`admin-user-status ${user.is_active ? 'active' : 'inactive'}`}>
                  {user.is_active ? 'Activo' : 'Inactivo'}
                </span>
              )}
            </div>
          </div>
          <button
            className="admin-user-close"
            type="button"
            aria-label="Cerrar información del usuario"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="admin-user-body">
          {loading ? (
            <div className="admin-user-state">
              <div className="admin-user-state-icon" aria-hidden="true">👤</div>
              <div className="admin-user-state-title">Cargando información…</div>
              <div className="admin-user-state-text">Estamos consultando el perfil del usuario.</div>
            </div>
          ) : (
            <>
              {error && (
                <div className="admin-user-note error" role="alert">
                  {error}. Se muestran los datos disponibles del envío.
                </div>
              )}
              {!user && !error && !participant.id && (
                <div className="admin-user-note">
                  {participant.notRegistered
                    ? 'Este participante no tiene una cuenta registrada vinculada al envío.'
                    : 'No hay un usuario registrado asociado a este participante.'}
                </div>
              )}

              <div className="admin-user-details">
                <div className="admin-user-detail">
                  <span className="admin-user-detail-label">Nombre</span>
                  <span className="admin-user-detail-value">{displayName}</span>
                </div>
                <div className="admin-user-detail">
                  <span className="admin-user-detail-label">Rol</span>
                  <span className="admin-user-detail-value">{roleLabel(displayRole)}</span>
                </div>
                <div className="admin-user-detail wide">
                  <span className="admin-user-detail-label">Correo electrónico</span>
                  <span className="admin-user-detail-value">
                    {displayEmail ? (
                      <a href={`mailto:${displayEmail}`}>{displayEmail}</a>
                    ) : (
                      'No registrado'
                    )}
                  </span>
                </div>
                {user && (
                  <>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Teléfono</span>
                      <span className="admin-user-detail-value">
                        {user.phone ? <a href={`tel:${user.phone}`}>{user.phone}</a> : 'No registrado'}
                      </span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Empresa</span>
                      <span className="admin-user-detail-value">{user.company || 'No registrada'}</span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Ciudad</span>
                      <span className="admin-user-detail-value">{user.city || 'No registrada'}</span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">País</span>
                      <span className="admin-user-detail-value">{user.country || 'No registrado'}</span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Tipo de cuenta</span>
                      <span className="admin-user-detail-value">{user.account_type || 'Freemium'}</span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Tipo de uso</span>
                      <span className="admin-user-detail-value">{usageLabel(user.usage_type)}</span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Calificación</span>
                      <span className="admin-user-detail-value">
                        {user.rating_count
                          ? `${Number(user.rating_avg).toFixed(1)} (${formatNumber(user.rating_count)} reseñas)`
                          : 'Sin calificaciones'}
                      </span>
                    </div>
                    <div className="admin-user-detail">
                      <span className="admin-user-detail-label">Fecha de registro</span>
                      <span className="admin-user-detail-value">{formatDateTime(user.created_at)}</span>
                    </div>
                    <div className="admin-user-detail wide">
                      <span className="admin-user-detail-label">ID de usuario</span>
                      <span className="admin-user-detail-value admin-user-detail-id">{user.id}</span>
                    </div>
                  </>
                )}
                {!user && participant.id && (
                  <div className="admin-user-detail wide">
                    <span className="admin-user-detail-label">ID de usuario</span>
                    <span className="admin-user-detail-value admin-user-detail-id">{participant.id}</span>
                  </div>
                )}
              </div>

              {error && (
                <button className="btn btn-ghost admin-user-retry" type="button" onClick={() => void loadUser()}>
                  Reintentar
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
