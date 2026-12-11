import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSession, getVisibleShipments, type VisibleShipment } from '../../../services/auth';
import MainNavigationToast, { useToast } from './Toast';

type FeedCategory = 'transito' | 'pendiente' | 'puja' | 'entregado' | 'alerta';
type FeedActionIcon = 'timeline' | 'map' | 'file' | 'star' | 'eye' | 'info' | 'chat';

type FeedAction = {
  label: string;
  icon: FeedActionIcon;
  primary: boolean;
};

type FeedShipment = {
  id: string;
  code: string;
  senderId: string;
  recipientId: string | null;
  carrierId: string | null;
  category: FeedCategory;
  emoji: string;
  gradient: string;
  route: [string, string];
  status: string;
  statusClass: string;
  desc: string;
  progress: number;
  progressLabel: string;
  meta: { time: string; transport: string };
  price: string;
  currency: string;
  weight: string;
  createdAt: string;
  suggestedDeliveryAt: string | null;
  actualDeliveryAt: string | null;
  receptor: string;
  receptorInitials: string;
  remitente: string;
  remitenteInitials: string;
  transportista: string;
  transportistaInitials: string;
  actions: FeedAction[];
  rawStatus: string;
};

const STATUS_META: Record<string, {
  emoji: string;
  category: FeedCategory;
  statusClass: string;
  gradient: string;
  progress: number;
  progressLabel: string;
  actions: FeedAction[];
}> = {
  EN_PUJA: {
    emoji: '💰', category: 'puja', statusClass: 'puja',
    gradient: 'linear-gradient(135deg, #fbbf24, #f59e0b)', progress: 58, progressLabel: 'Tiempo puja',
    actions: [{ label: 'Ver pujas', icon: 'eye', primary: true }],
  },
  EN_TRANSITO: {
    emoji: '🚚', category: 'transito', statusClass: 'transito',
    gradient: 'linear-gradient(135deg, #06b6d4, #10b981)', progress: 65, progressLabel: 'Progreso',
    actions: [{ label: 'Timeline', icon: 'timeline', primary: false }, { label: 'Ver mapa', icon: 'map', primary: true }],
  },
  DEVOLUCION: {
    emoji: '↩️', category: 'transito', statusClass: 'transito',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)', progress: 65, progressLabel: 'En devolución',
    actions: [{ label: 'Timeline', icon: 'timeline', primary: true }],
  },
  DEVOLUCION_EN_TRANSITO: {
    emoji: '↩️', category: 'transito', statusClass: 'transito',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)', progress: 80, progressLabel: 'Devolución en tránsito',
    actions: [{ label: 'Timeline', icon: 'timeline', primary: true }],
  },
  DEVOLUCION_RECIBIDA: {
    emoji: '✅', category: 'entregado', statusClass: 'entregado',
    gradient: 'linear-gradient(135deg, #10b981, #059669)', progress: 100, progressLabel: 'Devolución recibida',
    actions: [{ label: 'Timeline', icon: 'timeline', primary: true }],
  },
  ENTREGADO: {
    emoji: '✅', category: 'entregado', statusClass: 'entregado',
    gradient: 'linear-gradient(135deg, #8b5cf6, #ec4899)', progress: 100, progressLabel: 'Completado',
    actions: [{ label: 'Ver recibo', icon: 'file', primary: false }, { label: 'Calificar', icon: 'star', primary: true }],
  },
  ASIGNADA: {
    emoji: '📋', category: 'pendiente', statusClass: 'pendiente',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)', progress: 15, progressLabel: 'Esperando',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }, { label: 'Contactar', icon: 'chat', primary: true }],
  },
  ASIGNADA_PREFERENTE: {
    emoji: '⭐', category: 'pendiente', statusClass: 'pendiente',
    gradient: 'linear-gradient(135deg, #6366f1, #a855f7)', progress: 15, progressLabel: 'Preferente',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }, { label: 'Contactar', icon: 'chat', primary: true }],
  },
  PENDIENTE_RECOGIDA: {
    emoji: '📦', category: 'pendiente', statusClass: 'pendiente',
    gradient: 'linear-gradient(135deg, #f59e0b, #6366f1)', progress: 25, progressLabel: 'Por recoger',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }, { label: 'Contactar', icon: 'chat', primary: true }],
  },
  INCIDENTE: {
    emoji: '⚠️', category: 'alerta', statusClass: 'alerta',
    gradient: 'linear-gradient(135deg, #ef4444, #f59e0b)', progress: 0, progressLabel: 'Incidente',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }],
  },
  NO_ENTREGADO: {
    emoji: '⚠️', category: 'alerta', statusClass: 'alerta',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)', progress: 0, progressLabel: 'No entregado',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }],
  },
  CANCELADA: {
    emoji: '⚠️', category: 'alerta', statusClass: 'alerta',
    gradient: 'linear-gradient(135deg, #ef4444, #f59e0b)', progress: 0, progressLabel: 'Cancelado',
    actions: [{ label: 'Detalles', icon: 'info', primary: false }],
  },
};

const DEFAULT_STATUS = {
  emoji: '📦', category: 'pendiente' as FeedCategory, statusClass: 'pendiente',
  gradient: 'linear-gradient(135deg, #6366f1, #06b6d4)', progress: 5, progressLabel: 'Esperando',
  actions: [{ label: 'Detalles', icon: 'info' as FeedActionIcon, primary: false }],
};

type FeedQueryDetail = {
  filter?: string;
  search?: string;
  sort?: string;
};

type Props = {
  variant: 'home' | 'search';
};

const favoriteShipmentIds = new Set<string>();

const initialsOf = (name: string | null | undefined) =>
  (String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('') || 'SA').toUpperCase();

function metaForStatus(status: string | null | undefined) {
  const key = String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return STATUS_META[key] || DEFAULT_STATUS;
}

function mapShipment(raw: VisibleShipment): FeedShipment {
  const meta = metaForStatus(raw.status);
  const amount = raw.declared_value != null ? Number(raw.declared_value) : Number.NaN;
  const price = Number.isFinite(amount)
    ? `${raw.declared_value_currency || 'COP'} ${amount.toLocaleString('es-CO')}`
    : '---';
  const created = raw.created_at ? new Date(raw.created_at) : null;
  const createdAt = created && !Number.isNaN(created.getTime()) ? created.toLocaleString('es-CO') : 'Sin fecha';

  return {
    id: raw.id,
    code: raw.code,
    senderId: raw.sender_id,
    recipientId: raw.recipient_id,
    carrierId: raw.carrier_id,
    category: meta.category,
    emoji: meta.emoji,
    gradient: meta.gradient,
    route: [raw.origin, raw.destination],
    status: String(raw.status || '').replace(/_/g, ' '),
    statusClass: meta.statusClass,
    desc: raw.description || 'Sin descripción',
    progress: meta.progress,
    progressLabel: meta.progressLabel,
    meta: { time: createdAt, transport: 'Sin asignar' },
    price,
    currency: raw.declared_value_currency || 'COP',
    weight: `${raw.weight_kg ?? ''} kg`,
    createdAt: raw.created_at,
    suggestedDeliveryAt: raw.suggested_delivery_at ?? null,
    actualDeliveryAt: raw.actual_delivery_at ?? raw.picked_up_at ?? null,
    receptor: raw.recipient_name || 'Sin asignar',
    receptorInitials: initialsOf(raw.recipient_name),
    remitente: raw.sender_name || 'Sin asignar',
    remitenteInitials: initialsOf(raw.sender_name),
    transportista: raw.carrier_name || 'Sin asignar',
    transportistaInitials: raw.carrier_name ? initialsOf(raw.carrier_name) : 'SA',
    actions: meta.actions,
    rawStatus: raw.status,
  };
}

function ActionIcon({ name }: { name: FeedActionIcon }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'timeline':
      return <svg {...common}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>;
    case 'map':
      return <svg {...common}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>;
    case 'file':
      return <svg {...common}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>;
    case 'star':
      return <svg {...common}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>;
    case 'eye':
      return <svg {...common}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>;
    case 'chat':
      return <svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case 'info':
    default:
      return <svg {...common}><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>;
  }
}

function matchesSearch(item: FeedShipment, search: string) {
  if (!search) return true;
  const needle = search.toLowerCase();
  return item.code.toLowerCase().includes(needle)
    || item.route.join(' ').toLowerCase().includes(needle)
    || item.status.toLowerCase().includes(needle)
    || item.desc.toLowerCase().includes(needle)
    || item.meta.transport.toLowerCase().includes(needle)
    || item.receptor.toLowerCase().includes(needle);
}

function sortItems(items: FeedShipment[], sort: string) {
  const result = [...items];
  switch (sort) {
    case 'title-asc': result.sort((a, b) => a.code.localeCompare(b.code)); break;
    case 'title-desc': result.sort((a, b) => b.code.localeCompare(a.code)); break;
    case 'progress-desc': result.sort((a, b) => b.progress - a.progress); break;
    case 'progress-asc': result.sort((a, b) => a.progress - b.progress); break;
  }
  return result;
}

export default function ShipmentFeed({ variant }: Props) {
  const navigate = useNavigate();
  const { toast, showToast } = useToast();
  const [items, setItems] = useState<FeedShipment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('default');
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(favoriteShipmentIds));

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const session = getSession();
      if (!session) {
        if (!cancelled) {
          setItems([]);
          setLoaded(true);
        }
        return;
      }
      try {
        const rows = await getVisibleShipments(session);
        if (!cancelled) setItems((Array.isArray(rows) ? rows : []).map(mapShipment));
      } catch (error) {
        console.warn('No fue posible cargar los envíos del feed:', error);
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    void load();
    const refresh = () => { void load(); };
    window.addEventListener('refresh-sender-shipments', refresh);
    window.addEventListener('refresh-available-shipments', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('refresh-sender-shipments', refresh);
      window.removeEventListener('refresh-available-shipments', refresh);
    };
  }, []);

  useEffect(() => {
    const onQuery = (event: Event) => {
      const detail = (event as CustomEvent<FeedQueryDetail>).detail || {};
      setFilter(detail.filter || 'all');
      setSearch(detail.search || '');
      setSort(detail.sort || 'default');
    };
    window.addEventListener('main-navigation:feed-query', onQuery);
    return () => window.removeEventListener('main-navigation:feed-query', onQuery);
  }, []);

  const filtered = useMemo(
    () => sortItems(items.filter(item => (filter === 'all' || item.category === filter) && matchesSearch(item, search)), sort),
    [items, filter, search, sort],
  );

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('main-navigation:feed-count', {
      detail: { variant, count: filtered.length },
    }));
  }, [filtered.length, variant]);

  const toggleFavorite = useCallback((item: FeedShipment) => {
    setFavorites(previous => {
      const next = new Set(previous);
      if (next.has(item.id)) {
        next.delete(item.id);
        favoriteShipmentIds.delete(item.id);
      } else {
        next.add(item.id);
        favoriteShipmentIds.add(item.id);
        showToast('❤️ Agregado a favoritos', 'success');
      }
      return next;
    });
  }, [showToast]);

  const openTimeline = useCallback((item: FeedShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-timeline', {
      detail: {
        shipmentId: item.id,
        code: item.code,
        origin: item.route[0],
        destination: item.route[1],
        transport: item.transportista,
        recipientName: item.receptor,
        status: item.rawStatus,
        createdAt: item.createdAt,
        suggestedDeliveryAt: item.suggestedDeliveryAt,
        actualDeliveryAt: item.actualDeliveryAt,
      },
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openTracking = useCallback((item: FeedShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-tracking', {
      detail: {
        shipmentId: item.id,
        code: item.code,
        origin: item.route[0],
        destination: item.route[1],
        weight: item.weight,
        description: item.desc,
        status: item.rawStatus,
        suggestedDeliveryAt: item.suggestedDeliveryAt,
      },
    }));
  }, []);

  const openOffers = useCallback((item: FeedShipment) => {
    window.dispatchEvent(new CustomEvent('open-pujas-view', {
      detail: {
        shipmentId: item.id,
        code: item.code,
        origin: item.route[0],
        destination: item.route[1],
        weight: item.weight,
        description: item.desc,
        declaredValue: item.price !== '---' ? item.price : undefined,
        currency: item.currency,
        deliveryAt: item.suggestedDeliveryAt,
      },
    }));
  }, []);

  const openChat = useCallback((item: FeedShipment) => {
    navigate(`/app/chat?shipment=${encodeURIComponent(item.id)}`);
  }, [navigate]);

  const handleAction = useCallback((item: FeedShipment, action: FeedAction) => {
    if (action.icon === 'timeline') return openTimeline(item);
    if (action.icon === 'map') return openTracking(item);
    if (action.icon === 'eye' && item.category === 'puja') return openOffers(item);
    showToast(`${action.label} en ${item.code}`, 'info');
  }, [openOffers, openTimeline, openTracking, showToast]);

  const isSearch = variant === 'search';
  const emptyId = isSearch ? 'emptyStateSearch' : 'emptyState';

  return (
    <>
      <div className="feed-tagline">
        <span className="feed-tagline-text">
          {isSearch ? '🔎 Búsqueda avanzada de envíos' : '📡 Feed personalizado según tus envíos activos'}
        </span>
        {!isSearch && (
          <>
            <span className="feed-tag">🔥 Tendencias hoy</span>
            <span className="feed-tag">🚚 Rutas populares</span>
          </>
        )}
      </div>
      <div className="masonry-container">
        <div className="masonry">
          {filtered.map((item, index) => {
            const isFavorite = favorites.has(item.id);
            return (
              <article
                className="ship-card monitor-card"
                data-category={item.category}
                data-id={item.id}
                key={item.id}
                style={{ animationDelay: `${index * 40}ms` }}
                onClick={() => showToast(`Abriendo detalles ${item.code}`, 'info')}
              >
                <div className="monitor-card-header">
                  <div className="monitor-card-heading">
                    <div className={`monitor-card-icon ${item.statusClass}`}>{item.emoji}</div>
                    <div className="monitor-card-title-group">
                      <div className="monitor-card-title">Paquete <span className="package-id monitor-card-code">{item.code}</span></div>
                      <div className="monitor-card-route"><span>{item.route[0]}</span><span className="arrow">→</span><span>{item.route[1]}</span></div>
                    </div>
                  </div>
                  <div className="monitor-card-actions-top">
                    <span className={`monitor-status-pill ${item.statusClass}`}><span className="dot" />{item.status}</span>
                    {item.status.toUpperCase() !== 'ENTREGADO' && (
                      <button
                        className="card-chat-btn"
                        type="button"
                        aria-label={`Abrir chat del envío ${item.code}`}
                        title="Abrir chat"
                        onClick={event => { event.stopPropagation(); openChat(item); }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></svg>
                      </button>
                    )}
                    <button
                      className={`card-fav-btn${isFavorite ? ' active' : ''}`}
                      type="button"
                      aria-label={isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                      onClick={event => { event.stopPropagation(); toggleFavorite(item); }}
                    >
                      <svg viewBox="0 0 24 24" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
                    </button>
                  </div>
                </div>
                <div className="monitor-card-details">
                  <div className="monitor-card-detail">
                    <div className="monitor-card-detail-heading"><span className="monitor-card-detail-icon">👤</span><span className="monitor-card-detail-label">Receptor</span></div>
                    <span className="monitor-card-detail-value">{item.receptor || 'Sin asignar'}</span>
                  </div>
                  <div className="monitor-card-detail">
                    <div className="monitor-card-detail-heading"><span className="monitor-card-detail-icon">🚚</span><span className="monitor-card-detail-label">Transportista</span></div>
                    <span className="monitor-card-detail-value">{item.transportista || item.meta.transport || 'Sin asignar'}</span>
                  </div>
                  <div className="monitor-card-detail">
                    <div className="monitor-card-detail-heading"><span className="monitor-card-detail-icon">{item.category === 'puja' ? '💰' : '💎'}</span><span className="monitor-card-detail-label">{item.category === 'puja' ? 'Mejor oferta' : 'Valor del envío'}</span></div>
                    <span className="monitor-card-detail-value">{item.price || '—'}</span>
                  </div>
                  <div className="monitor-card-detail">
                    <div className="monitor-card-detail-heading"><span className="monitor-card-detail-icon">📋</span><span className="monitor-card-detail-label">Detalle</span></div>
                    <span className="monitor-card-detail-value description">{item.desc}</span>
                  </div>
                </div>
                <div className="monitor-card-progress">
                  <div className="monitor-card-progress-head"><span className="monitor-card-progress-label">{item.progressLabel}</span><span className="monitor-card-progress-value">{item.progress}%</span></div>
                  <div className="progress-bar"><div className={`progress-fill ${item.statusClass}`} style={{ width: `${item.progress}%` }} /></div>
                </div>
                <div className="monitor-card-footer">
                  <div className="monitor-card-meta">
                    <span className="monitor-card-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                      {item.meta.time}
                    </span>
                  </div>
                  <div className="monitor-card-buttons">
                    {item.actions.map(action => (
                      <button
                        className={`card-action-btn${action.primary ? ' primary' : ''}`}
                        type="button"
                        key={`${item.id}-${action.icon}-${action.label}`}
                        onClick={event => { event.stopPropagation(); handleAction(item, action); }}
                      >
                        <ActionIcon name={action.icon} />
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <div className={`empty-state${loaded && filtered.length === 0 ? ' visible' : ''}`} id={emptyId}>
          <div className="empty-state-icon">🔍</div>
          <div className="empty-state-title">{isSearch ? 'No se encontraron resultados' : 'No se encontraron envíos'}</div>
          <div className="empty-state-text">{isSearch ? 'Intenta con otros términos de búsqueda' : 'Intenta con otro filtro o término de búsqueda'}</div>
        </div>
      </div>
      <MainNavigationToast toast={toast} id={isSearch ? 'searchToast' : 'homeFeedToast'} />
    </>
  );
}
