import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { AdminUser } from '../../../services/auth';
import NotificationPreferencesPanel from '../../notificaciones/components/NotificationPreferencesPanel';

type Props = {
  user: AdminUser;
  onClose: () => void;
};

export default function AdminUserNotificationsModal({ user, onClose }: Props) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="admin-chat-overlay admin-user-notifications-overlay"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="admin-chat-modal admin-user-notifications-modal"
        id="adminUserNotificationsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adminUserNotificationsTitle"
      >
        <div className="admin-chat-header">
          <div className="admin-chat-header-icon" aria-hidden="true">
            🔔
          </div>
          <div className="admin-chat-header-text">
            <h3 id="adminUserNotificationsTitle">Notificaciones del usuario</h3>
            <div className="admin-chat-header-sub">
              {user.name} · {user.email}
            </div>
          </div>
          <button
            className="admin-chat-close"
            id="adminUserNotificationsClose"
            type="button"
            aria-label="Cerrar notificaciones del usuario"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="admin-user-notifications-body">
          <NotificationPreferencesPanel targetUserId={user.id} targetUserName={user.name} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
