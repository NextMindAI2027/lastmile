import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getNotifications,
  getSession,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItemDto,
} from '../../../services/auth';

type Props = { embedded?: boolean };
type FilterKey = 'all' | 'package' | 'bid' | 'blockchain' | 'signature';
type ToastState = { message: string; type: 'success' | 'error' | 'info' } | null;

const TYPE_META: Record<string, { icon: string; label: string }> = {
  package: { icon: '📦', label: 'Paquete' },
  bid: { icon: '💰', label: 'Puja' },
  blockchain: { icon: '🔗', label: 'Blockchain' },
  signature: { icon: '✍️', label: 'Firma' },
};

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Todas' },
  { key: 'package', label: '📦 Paquetes' },
  { key: 'bid', label: '💰 Pujas' },
  { key: 'blockchain', label: '🔗 Blockchain' },
  { key: 'signature', label: '✍️ Firmas' },
];

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const diffDays = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) return 'Ahora';
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Hace ${diffHours} ${diffHours === 1 ? 'hora' : 'horas'}`;
  return date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

export default function NotificacionesPage({ embedded = false }: Props) {
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItemDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'no-session' | 'error'>('loading');
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!embedded) document.body.classList.add('notifications-page');
    return () => {
      if (!embedded) document.body.classList.remove('notifications-page');
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    };
  }, [embedded]);

  const load = useCallback(async () => {
    const session = getSession();
    if (!session) {
      setStatus('no-session');
      return;
    }
    setStatus(current => current === 'ready' ? current : 'loading');
    try {
      const feed = await getNotifications(session, 60);
      const nextItems = feed.items || [];
      setItems(nextItems);
      setTotalCount(feed.total_count ?? nextItems.length);
      setUnreadCount(feed.unread_count ?? nextItems.filter(item => !item.read).length);
      setStatus('ready');
    } catch (cause) {
      console.warn('No fue posible cargar las notificaciones:', cause);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
    const onOpen = () => { void load(); };
    window.addEventListener('notifications-panel-opened', onOpen);
    return () => window.removeEventListener('notifications-panel-opened', onOpen);
  }, [load]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('notifications-updated', { detail: { unreadCount } }));
  }, [unreadCount]);

  const counts = useMemo(() => ({
    all: totalCount,
    package: items.filter(item => item.type === 'package').length,
    bid: items.filter(item => item.type === 'bid').length,
    blockchain: items.filter(item => item.type === 'blockchain').length,
    signature: items.filter(item => item.type === 'signature').length,
  }), [items, totalCount]);

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter(item => {
      const matchesFilter = filter === 'all' || item.type === filter;
      const matchesSearch = !term || `${item.title} ${item.description}`.toLowerCase().includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [filter, items, search]);

  const groups = useMemo(() => {
    const result = new Map<string, NotificationItemDto[]>();
    filteredItems.forEach(item => {
      const label = dayLabel(item.created_at);
      result.set(label, [...(result.get(label) ?? []), item]);
    });
    return [...result.entries()];
  }, [filteredItems]);

  const todayCount = items.filter(item => dayLabel(item.created_at) === dayLabel(new Date().toISOString())).length;

  const markReadLocally = (item: NotificationItemDto): boolean => {
    if (item.read) return false;
    setItems(current => current.map(entry => entry.id === item.id ? { ...entry, read: true } : entry));
    setUnreadCount(current => Math.max(0, current - 1));
    return true;
  };

  const handleMarkRead = (item: NotificationItemDto) => {
    if (!markReadLocally(item)) return;
    const session = getSession();
    if (session) {
      markNotificationRead(session, item.id).catch(error => {
        console.warn('No fue posible marcar la notificación:', error);
      });
    }
    showToast('Notificación marcada como leída', 'success');
  };

  const handleAction = (item: NotificationItemDto) => {
    markReadLocally(item);
    const session = getSession();
    if (session) {
      markNotificationRead(session, item.id).catch(error => {
        console.warn('No fue posible marcar la notificación:', error);
      });
    }
    if (item.shipment_id) {
      window.dispatchEvent(new CustomEvent(item.action === 'bids' ? 'open-shipment-bids' : 'open-shipment-timeline', {
        detail: { shipmentId: item.shipment_id },
        bubbles: true,
      }));
      document.getElementById('closeNotificationsPopup')?.click();
    }
  };

  const markAll = async () => {
    const session = getSession();
    if (!session) {
      showToast('Inicia sesión para gestionar tus notificaciones', 'error');
      return;
    }
    if (!unreadCount) {
      showToast('No hay notificaciones sin leer', 'info');
      return;
    }
    const pending = items.filter(item => !item.read);
    setItems(current => current.map(item => ({ ...item, read: true })));
    setUnreadCount(0);
    try {
      const marked = await markAllNotificationsRead(session);
      showToast(`${marked || pending.length} notificaciones marcadas como leídas`, 'success');
    } catch (cause) {
      console.warn('No fue posible marcar todas las notificaciones:', cause);
      showToast('No fue posible actualizar las notificaciones', 'error');
    }
  };

  const back = () => {
    if (embedded) {
      document.getElementById('closeNotificationsPopup')?.click();
      return;
    }
    navigate(-1);
  };

  return (
    <div className={`notification-page${embedded ? ' embedded' : ''}`}>
      {!embedded && (
        <>
          <div className="bg-blob blob-1" />
          <div className="bg-blob blob-2" />
          <div className="bg-blob blob-3" />
        </>
      )}

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <header className="header">
        <div className="header-content">
          <button type="button" className="back-btn" id="backBtn" onClick={back}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">🔔 NOTIFICACIONES</h1>
          <button type="button" className="mark-all-btn" id="markAllBtn" onClick={() => void markAll()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>Marcar leídas</span>
          </button>
        </div>
      </header>

      <main className="main-container">
        <div className="stats-summary">
          <div className="stat-mini unread">
            <div className="stat-mini-value" id="unreadCount">{status === 'loading' ? '–' : unreadCount}</div>
            <div className="stat-mini-label">No leídas</div>
          </div>
          <div className="stat-mini today">
            <div className="stat-mini-value" id="todayCount">{status === 'loading' ? '–' : todayCount}</div>
            <div className="stat-mini-label">Hoy</div>
          </div>
          <div className="stat-mini total">
            <div className="stat-mini-value" id="totalCount">{status === 'loading' ? '–' : totalCount}</div>
            <div className="stat-mini-label">Total</div>
          </div>
        </div>

        <div className="filters-card">
          <div className="search-wrapper">
            <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              className="search-input"
              id="searchInput"
              placeholder="Buscar notificaciones..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-chips" id="filterChips">
            {FILTERS.map(option => (
              <button
                key={option.key}
                type="button"
                className={`filter-chip${filter === option.key ? ' active' : ''}`}
                data-filter={option.key}
                onClick={() => setFilter(option.key)}
              >
                <span>{option.label}</span>
                <span className="count">{counts[option.key]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="notifications-list" id="notificationsList">
          {status === 'no-session' ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔒</div>
              <div className="empty-state-title">Inicia sesión</div>
              <div className="empty-state-text">Necesitas una sesión activa para ver tus notificaciones.</div>
            </div>
          ) : status === 'error' ? (
            <div className="empty-state">
              <div className="empty-state-icon">⚠️</div>
              <div className="empty-state-title">No fue posible cargar las notificaciones</div>
              <div className="empty-state-text">Revisa tu conexión e inténtalo de nuevo.</div>
            </div>
          ) : status === 'loading' ? (
            <div className="empty-state">
              <div className="empty-state-text">Cargando notificaciones…</div>
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔔</div>
              <div className="empty-state-title">No tienes notificaciones</div>
              <div className="empty-state-text">Aquí verás los cambios de tus envíos, las pujas recibidas y las incidencias.</div>
            </div>
          ) : groups.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔍</div>
              <div className="empty-state-title">No se encontraron notificaciones</div>
              <div className="empty-state-text">Intenta con otros filtros o términos de búsqueda</div>
            </div>
          ) : (
            groups.map(([label, groupItems]) => (
              <div key={label} className="time-group" data-time={label.toLowerCase()}>
                <div className="time-group-header">
                  <span className="time-group-label">{label}</span>
                  <div className="time-group-line" />
                </div>
                {groupItems.map(item => {
                  const meta = TYPE_META[item.type] || { icon: '🔔', label: 'Aviso' };
                  const actionLabel = item.action === 'bids' ? 'Ver pujas' : 'Ver detalles';
                  return (
                    <div key={item.id} className={`notification-item${item.read ? '' : ' unread'} type-${item.type}`}>
                      <div className={`notification-icon ${item.type}`}>{meta.icon}</div>
                      <div className="notification-content">
                        <div className="notification-title">{item.title}</div>
                        <div className="notification-description">{item.description}</div>
                        <div className="notification-meta">
                          <span className="notification-time">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 6 12 12 16 14" />
                            </svg>
                            {timeLabel(item.created_at)}
                          </span>
                          {!item.read && <span className="notification-tag new">🟢 NUEVA</span>}
                          <span className={`notification-tag ${item.type}`}>{meta.label}</span>
                        </div>
                        <div className="notification-actions">
                          <button type="button" className="notification-action-btn primary" onClick={() => handleAction(item)}>
                            {actionLabel}
                          </button>
                        </div>
                      </div>
                      {!item.read && (
                        <button type="button" className="mark-read-btn" aria-label="Marcar como leída" onClick={() => handleMarkRead(item)}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
