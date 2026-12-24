import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getAdminUserNotificationPreferences,
  getNotificationPreferences,
  getSession,
  updateAdminUserNotificationPreference,
  updateAdminUserNotificationPreferences,
  updateNotificationPreference,
  updateNotificationPreferences,
  type NotificationPreferenceDto,
} from '../../../services/auth';
import './notification-preferences.css';

const CATEGORY_LABELS: Record<string, string> = {
  'envíos': 'Proceso del envío',
  envios: 'Proceso del envío',
  incidencias: 'Incidencias y apoyo',
};

type Feedback = { type: 'success' | 'error'; message: string };

type Props = {
  targetUserId?: string;
  targetUserName?: string;
};

function messageFromError(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export default function NotificationPreferencesPanel({ targetUserId, targetUserName }: Props) {
  const [items, setItems] = useState<NotificationPreferenceDto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pendingCodes, setPendingCodes] = useState<string[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  const load = useCallback(async () => {
    const session = getSession();
    if (!session) {
      setStatus('error');
      setError('Inicia sesión para configurar las notificaciones.');
      return;
    }
    setStatus('loading');
    setError(null);
    setFeedback(null);
    try {
      const data = targetUserId
        ? await getAdminUserNotificationPreferences(session, targetUserId)
        : await getNotificationPreferences(session);
      setItems(Array.isArray(data.items) ? data.items : []);
      setStatus('ready');
    } catch (cause) {
      setStatus('error');
      setError(
        messageFromError(
          cause,
          targetUserId
            ? `No fue posible cargar las notificaciones de ${targetUserName || 'el usuario'}.`
            : 'No fue posible cargar la configuración de notificaciones.',
        ),
      );
    }
  }, [targetUserId, targetUserName]);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const groups = new Map<string, NotificationPreferenceDto[]>();
    for (const item of items) {
      const category = item.category || 'envíos';
      groups.set(category, [...(groups.get(category) ?? []), item]);
    }
    return [...groups.entries()];
  }, [items]);

  const enabledCount = items.filter(item => item.enabled).length;
  const totalCount = items.length;
  const allEnabled = totalCount > 0 && enabledCount === totalCount;
  const allDisabled = totalCount > 0 && enabledCount === 0;
  const busy = savingAll || pendingCodes.length > 0;

  const toggleItem = async (code: string, enabled: boolean) => {
    if (pendingCodes.includes(code) || savingAll) return;
    const session = getSession();
    if (!session) {
      setFeedback({ type: 'error', message: 'Inicia sesión para guardar los cambios.' });
      return;
    }
    const previous = items.find(item => item.code === code)?.enabled;
    setFeedback(null);
    setPendingCodes(current => [...current, code]);
    setItems(current => current.map(item => (
      item.code === code ? { ...item, enabled } : item
    )));
    try {
      const updated = targetUserId
        ? await updateAdminUserNotificationPreference(session, targetUserId, code, enabled)
        : await updateNotificationPreference(session, code, enabled);
      setItems(current => current.map(item => (
        item.code === code ? updated : item
      )));
      setFeedback({
        type: 'success',
        message: `${updated.name}: ${updated.enabled ? 'activada' : 'desactivada'}.`,
      });
    } catch (cause) {
      if (previous !== undefined) {
        setItems(current => current.map(item => (
          item.code === code ? { ...item, enabled: previous } : item
        )));
      }
      setFeedback({
        type: 'error',
        message: messageFromError(cause, 'No fue posible guardar la preferencia.'),
      });
    } finally {
      setPendingCodes(current => current.filter(item => item !== code));
    }
  };

  const setAll = async (enabled: boolean) => {
    if (savingAll || !items.length) return;
    const session = getSession();
    if (!session) {
      setFeedback({ type: 'error', message: 'Inicia sesión para guardar los cambios.' });
      return;
    }
    setSavingAll(true);
    setFeedback(null);
    try {
      const updates = items.map(item => ({ code: item.code, enabled }));
      const data = targetUserId
        ? await updateAdminUserNotificationPreferences(session, targetUserId, updates)
        : await updateNotificationPreferences(session, updates);
      setItems(Array.isArray(data.items) ? data.items : []);
      setFeedback({
        type: 'success',
        message: enabled
          ? 'Todas las notificaciones fueron activadas.'
          : 'Todas las notificaciones fueron desactivadas.',
      });
    } catch (cause) {
      setFeedback({
        type: 'error',
        message: messageFromError(cause, 'No fue posible actualizar las notificaciones.'),
      });
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div className="notification-pref-panel" id="notificationPreferencesPanel">
      {status === 'loading' && (
        <div className="notification-pref-state">Cargando notificaciones…</div>
      )}
      {status === 'error' && (
        <div className="notification-pref-state error" id="notificationPreferencesError" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="settings-modal-btn"
            id="notificationPreferencesRetry"
            onClick={() => void load()}
          >
            Reintentar
          </button>
        </div>
      )}
      {status === 'ready' && (
        <>
          <div className="notification-pref-toolbar">
            <div className="notification-pref-summary">
              <strong id="notificationPreferencesSummary">
                {enabledCount} de {totalCount} notificaciones activas
              </strong>
              <span>Los cambios se guardan automáticamente.</span>
            </div>
            <div className="notification-pref-toolbar-actions">
              <button
                type="button"
                className="settings-modal-btn"
                id="notificationPreferencesEnableAll"
                disabled={busy || allEnabled}
                onClick={() => void setAll(true)}
              >
                Activar todas
              </button>
              <button
                type="button"
                className="settings-modal-btn"
                id="notificationPreferencesDisableAll"
                disabled={busy || allDisabled}
                onClick={() => void setAll(false)}
              >
                Desactivar todas
              </button>
            </div>
          </div>

          {feedback && (
            <p
              className={`notification-pref-feedback ${feedback.type}`}
              id="notificationPreferencesFeedback"
              role={feedback.type === 'error' ? 'alert' : 'status'}
            >
              {feedback.message}
            </p>
          )}

          <div className="notification-pref-list" id="notificationPreferencesList">
            {grouped.map(([category, groupItems]) => (
              <section key={category} className="notification-pref-group">
                <h4>{CATEGORY_LABELS[category] ?? category}</h4>
                {groupItems.map(item => {
                  const isPending = pendingCodes.includes(item.code);
                  return (
                    <div
                      key={item.code}
                      className={`notification-pref-item${item.enabled ? ' is-enabled' : ''}`}
                      data-notification-code={item.code}
                    >
                      <div className="notification-pref-copy">
                        <div className="notification-pref-title-row">
                          <strong>{item.name}</strong>
                          <div className="notification-pref-channels">
                            {item.in_app_enabled && <span>App</span>}
                            {item.email_enabled && <span className="email">Correo</span>}
                          </div>
                        </div>
                        <p>{item.description}</p>
                      </div>
                      <label
                        className="notification-pref-switch"
                        aria-label={`${item.enabled ? 'Desactivar' : 'Activar'} ${item.name}`}
                      >
                        <input
                          id={`notificationPref-${item.code}`}
                          type="checkbox"
                          role="switch"
                          checked={item.enabled}
                          disabled={isPending || savingAll}
                          onChange={event => void toggleItem(item.code, event.target.checked)}
                        />
                        <span className="notification-pref-slider" aria-hidden="true" />
                      </label>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>

          <p className="notification-pref-note">
            Si desactivas una notificación, no aparecerá en tu centro de notificaciones ni se
            enviará por correo cuando ese canal esté disponible.
          </p>
        </>
      )}
    </div>
  );
}
