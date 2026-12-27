import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { getSession, getVisibleShipments, type VisibleShipment } from '../../../services/auth';
import ReturnQrModal from '../components/ReturnQrModal';
import ReturnWarningModal from '../../../shared/qr/ReturnWarningModal';
import type {
  ReceptorFilterKey,
  ReceptorShipmentSummary,
  ReceptorSortKey,
} from '../models/dashboardreceptor.model';
import { dashboardreceptorService } from '../services/dashboardreceptor.service';
import {
  RECEPTOR_FILTERS,
  RECEPTOR_SORT_OPTIONS,
  RECEPTOR_VISIBLE_STATUSES,
  formatReceptorDate,
  isReceptorActive,
  isReceptorSameMonth,
  matchesReceptorFilter,
  matchesReceptorSearch,
  normalizeReceptorSearch,
  receptorFreight,
  receptorNavigationDetail,
  receptorPaymentLabel,
  receptorSortValue,
  receptorStatusMeta,
} from '../utils/receptorShipments';
import DashboardChatbotTools from '../../chatbot/DashboardChatbotTools';
import { DASHBOARD_CHATBOT_CONTEXTS } from '../../chatbot/context';
import './dashboardreceptor.css';

type Props = { embedded?: boolean };
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

type ActorRatingSavedDetail = {
  shipmentId?: string;
  actor?: { role?: string };
  result?: {
    punctuality: number;
    package_condition: number;
    communication: number;
  };
};

const TRACKING_ROUTE_TOOLTIP = 'Haz clic para abrir el seguimiento del envío';
const STATUS_POLL_MS = 15000;

const TABLE_COLUMNS: Array<{ key: ReceptorSortKey; label: string }> = [
  { key: 'id', label: 'ID' },
  { key: 'sender', label: 'Remitente' },
  { key: 'route', label: 'Ruta' },
  { key: 'carrier', label: 'Transportador' },
  { key: 'freight', label: 'Valor flete' },
  { key: 'payment', label: 'Forma pago' },
  { key: 'delivery', label: 'Llegada estimada' },
  { key: 'status', label: 'Proceso del envío' },
  { key: 'created', label: 'Creado' },
];

function isReceptorFilterKey(value: unknown): value is ReceptorFilterKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RECEPTOR_FILTERS, value);
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function StatusBadge({ status }: { status: string }) {
  const meta = receptorStatusMeta(status);
  return (
    <span className={`status-badge ${meta.className}`}>
      <span className="status-dot" />
      {meta.label}
    </span>
  );
}

export default function DashBoardReceptorPage({ embedded = false }: Props) {
  const navigate = useNavigate();
  const [shipments, setShipments] = useState<VisibleShipment[]>([]);
  const [activeFilter, setActiveFilter] = useState<ReceptorFilterKey>('todos');
  const [carrierFilter, setCarrierFilter] = useState('all');
  const [sortKey, setSortKey] = useState<ReceptorSortKey>('created');
  const [sortAsc, setSortAsc] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<ToastState>(null);
  const [loaded, setLoaded] = useState(false);
  const [returnQrShipment, setReturnQrShipment] = useState<VisibleShipment | null>(null);
  const [returnWarning, setReturnWarning] = useState<string | null>(null);
  const refreshInFlight = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const openActorRating = useCallback((shipment: VisibleShipment) => {
    if (!shipment.carrier_id) {
      showToast('El envío aún no tiene transportista asignado', 'error');
      return;
    }
    window.dispatchEvent(new CustomEvent('open-actor-rating', {
      detail: {
        shipmentId: String(shipment.id),
        code: shipment.code,
        actor: {
          id: String(shipment.carrier_id),
          name: shipment.carrier_name || 'Transportista',
          role: 'transportista',
          rating_avg: 0,
          rating_count: 0,
          my_rating: null,
          can_rate: true,
        },
      },
    }));
  }, [showToast]);

  const loadShipments = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    const session = getSession();
    if (!session) {
      refreshInFlight.current = false;
      setLoaded(true);
      showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }
    try {
      const rows = await dashboardreceptorService.getVisible(session);
      const recipientId = String(session.user?.id || '');
      const canOperateAsReceptor = Boolean(session.user?.is_admin) || session.user?.role === 'administrador';
      const next = (Array.isArray(rows) ? rows : []).filter(shipment => {
        const isPickupRequester = shipment.service_type === 'LOGISTICA_INVERSA'
          && String(shipment.sender_id || '') === recipientId;
        const isRecipientVisible = RECEPTOR_VISIBLE_STATUSES.has(shipment.status)
          && (canOperateAsReceptor || String(shipment.recipient_id || '') === recipientId);
        return isPickupRequester || isRecipientVisible;
      });
      setShipments(next);
      setLoaded(true);

      const pendingRating = window.sessionStorage.getItem('pending-receptor-rating');
      if (pendingRating) {
        try {
          const { shipmentId } = JSON.parse(pendingRating) as { shipmentId?: string };
          const pendingShipment = next.find(item => String(item.id) === String(shipmentId));
          if (pendingShipment) {
            window.sessionStorage.removeItem('pending-receptor-rating');
            window.setTimeout(() => openActorRating(pendingShipment), 0);
          }
        } catch {
          window.sessionStorage.removeItem('pending-receptor-rating');
        }
      }
    } catch (error) {
      console.warn('No fue posible cargar los paquetes del receptor:', error);
      showToast('No fue posible cargar los paquetes', 'error');
    } finally {
      refreshInFlight.current = false;
    }
  }, [openActorRating, showToast]);

  useEffect(() => {
    if (!embedded) document.body.classList.add('dashboard-receptor-page');
    return () => {
      document.body.classList.remove('dashboard-receptor-page');
    };
  }, [embedded]);

  useEffect(() => {
    void loadShipments();
  }, [loadShipments]);

  useEffect(() => {
    const validateShipmentStatuses = () => {
      if (document.hidden || refreshInFlight.current) return;
      void loadShipments();
    };
    const onVisibilityChange = () => {
      if (!document.hidden) validateShipmentStatuses();
    };
    const onRefresh = () => {
      void loadShipments();
    };

    const timer = window.setInterval(validateShipmentStatuses, STATUS_POLL_MS);
    window.addEventListener('refresh-receptor-shipments', onRefresh);
    window.addEventListener('focus', validateShipmentStatuses);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('refresh-receptor-shipments', onRefresh);
      window.removeEventListener('focus', validateShipmentStatuses);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadShipments]);

  useEffect(() => {
    const applyFilter = (event: Event) => {
      const filter = (event as CustomEvent<{ filter?: unknown }>).detail?.filter;
      if (isReceptorFilterKey(filter)) setActiveFilter(filter);
    };
    window.addEventListener('apply-receptor-filter', applyFilter);
    return () => window.removeEventListener('apply-receptor-filter', applyFilter);
  }, []);

  useEffect(() => {
    const onActorRated = (event: Event) => {
      const detail = (event as CustomEvent<ActorRatingSavedDetail>).detail;
      if (!detail?.shipmentId || detail.actor?.role !== 'transportista') return;
      const average = detail.result
        ? (detail.result.punctuality + detail.result.package_condition + detail.result.communication) / 3
        : 0;
      setShipments(current => current.map(shipment =>
        String(shipment.id) === String(detail.shipmentId) ? { ...shipment, my_rating: average } : shipment
      ));
    };
    window.addEventListener('actor-rating-saved', onActorRated);
    return () => window.removeEventListener('actor-rating-saved', onActorRated);
  }, []);

  useEffect(() => {
    const homeSearchInput = document.getElementById('homeSearch') as HTMLInputElement | null;
    if (!homeSearchInput) {
      setSearchQuery('');
      return;
    }
    setSearchQuery(homeSearchInput.value || '');
    const onSearch = () => setSearchQuery(homeSearchInput.value || '');
    homeSearchInput.addEventListener('input', onSearch);
    homeSearchInput.addEventListener('search', onSearch);
    return () => {
      homeSearchInput.removeEventListener('input', onSearch);
      homeSearchInput.removeEventListener('search', onSearch);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const carriers = useMemo(() => {
    return [...new Set(
      shipments
        .map(shipment => String(shipment.carrier_name || 'Sin asignar').trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'es'));
  }, [shipments]);

  useEffect(() => {
    if (carrierFilter !== 'all' && !carriers.includes(carrierFilter)) setCarrierFilter('all');
  }, [carrierFilter, carriers]);

  const summary = useMemo<ReceptorShipmentSummary>(() => {
    const now = new Date();
    const normalizedQuery = normalizeReceptorSearch(searchQuery);
    return {
      todos: shipments.length,
      esperados: shipments.filter(isReceptorActive).length,
      transito: shipments.filter(shipment =>
        shipment.status === 'EN_TRANSITO'
        || shipment.status === 'DEVOLUCION'
        || shipment.status === 'DEVOLUCION_EN_TRANSITO'
      ).length,
      firmar: shipments.filter(shipment =>
        shipment.status === 'EN_TRANSITO' && matchesReceptorSearch(shipment, normalizedQuery)
      ).length,
      recibidos: shipments.filter(shipment =>
        shipment.status === 'ENTREGADO' && isReceptorSameMonth(shipment.actual_delivery_at, now)
      ).length,
    };
  }, [searchQuery, shipments]);

  useEffect(() => {
    if (!loaded) return;
    window.dispatchEvent(new CustomEvent('receptor-shipments-summary', { detail: summary }));
  }, [loaded, summary]);

  const filteredShipments = useMemo(() => {
    const normalizedQuery = normalizeReceptorSearch(searchQuery);
    const items = shipments
      .filter(shipment => matchesReceptorFilter(shipment, activeFilter))
      .filter(shipment => matchesReceptorSearch(shipment, normalizedQuery))
      .filter(shipment => carrierFilter === 'all' || String(shipment.carrier_name || 'Sin asignar').trim() === carrierFilter);

    return [...items].sort((a, b) => {
      const valueA = receptorSortValue(a, sortKey);
      const valueB = receptorSortValue(b, sortKey);
      let comparison: number;
      if (typeof valueA === 'string' || typeof valueB === 'string') {
        comparison = String(valueA).localeCompare(String(valueB), 'es', { numeric: true, sensitivity: 'base' });
      } else if (valueA < valueB) {
        comparison = -1;
      } else if (valueA > valueB) {
        comparison = 1;
      } else {
        comparison = 0;
      }
      return sortAsc ? comparison : -comparison;
    });
  }, [activeFilter, carrierFilter, searchQuery, shipments, sortAsc, sortKey]);

  const toggleSort = (key: ReceptorSortKey) => {
    if (sortKey === key) {
      setSortAsc(value => !value);
      return;
    }
    setSortKey(key);
    setSortAsc(key !== 'created');
  };

  const handleSortSelect = (value: string) => {
    const next = value as ReceptorSortKey;
    setSortKey(next);
    setSortAsc(next !== 'created');
  };

  const activateWithKeyboard = (event: ReactKeyboardEvent<HTMLElement>, action: () => void) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    action();
  };

  const openConfirm = (shipment: VisibleShipment) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: {
        shipmentId: String(shipment.id),
        code: shipment.code,
        mode: 'delivery',
        origin: shipment.origin,
        destination: shipment.destination,
        weight: shipment.weight_kg != null ? String(shipment.weight_kg) : undefined,
        recipientName: shipment.recipient_name,
        carrierName: shipment.carrier_name,
      },
    }));
  };

  const openIncident = (shipment: VisibleShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-incident', {
      detail: {
        shipmentId: String(shipment.id),
        code: shipment.code,
        readOnly: true,
      },
    }));
  };

  const openTimeline = (shipment: VisibleShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-timeline', {
      detail: receptorNavigationDetail(shipment),
    }));
  };

  const openReceipt = (shipment: VisibleShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-receipt', {
      detail: receptorNavigationDetail(shipment),
    }));
  };

  const openTracking = (shipment: VisibleShipment) => {
    window.dispatchEvent(new CustomEvent('open-shipment-tracking', {
      detail: receptorNavigationDetail(shipment),
    }));
  };

  const openReturnQr = useCallback((shipment: VisibleShipment) => {
    setReturnQrShipment(shipment);
  }, []);

  const validateReturnQr = useCallback(async () => {
    const active = returnQrShipment;
    if (!active) return;
    const session = getSession();
    if (!session) {
      showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }

    try {
      const rows = await getVisibleShipments(session, undefined, undefined, undefined, active.id);
      const current = Array.isArray(rows)
        ? rows.find(row => String(row.id) === String(active.id))
        : null;
      const status = String(current?.status || '').trim().toUpperCase();

      setReturnQrShipment(null);
      if (status === 'DEVOLUCION') {
        setReturnWarning(
          'No se ha aceptado la devolución por parte del transportador, el envío continuará en estado DEVOLUCIÓN',
        );
        return;
      }
      if (status) showToast('El estado de la devolución fue actualizado.', 'info');
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'No fue posible validar la devolución',
        'error',
      );
    }
  }, [returnQrShipment, showToast]);

  const openChat = (shipment: VisibleShipment) => {
    navigate(`/app/chat?shipment=${encodeURIComponent(String(shipment.id))}&locked=1`);
  };

  const openPickupBids = (shipment: VisibleShipment) => {
    navigate('/app/pujas', {
      state: {
        shipment: {
          shipmentId: shipment.id,
          code: shipment.code,
          status: shipment.status,
          origin: shipment.origin,
          destination: shipment.destination,
          weight: shipment.weight_kg != null ? String(shipment.weight_kg) : undefined,
          description: shipment.description,
          declaredValue:
            shipment.declared_value != null
              ? `${shipment.declared_value_currency || 'COP'} ${Number(shipment.declared_value).toLocaleString('es-CO')}`
              : undefined,
          currency: shipment.declared_value_currency || 'COP',
          deliveryAt: shipment.suggested_delivery_at || null,
          senderName: shipment.sender_name,
          senderEmail: shipment.sender_email,
          recipientName: shipment.recipient_name,
          recipientEmail: shipment.recipient_email,
          preferredCarrierId: shipment.preferred_carrier_id || null,
        },
      },
    });
  };

  const renderProcessActions = (shipment: VisibleShipment): ReactNode => {
    const activeSession = getSession();
    const activeUserId = String(activeSession?.user?.id || '');
    const canOperateAsReceptor = Boolean(activeSession?.user?.is_admin) || activeSession?.user?.role === 'administrador';
    const canConfirmReception = canOperateAsReceptor || String(shipment.recipient_id || '') === activeUserId;
    const isPickupRequester = shipment.service_type === 'LOGISTICA_INVERSA'
      && String(shipment.sender_id || '') === activeUserId;
    if (isPickupRequester && shipment.status === 'EN_PUJA') {
      return (
        <button className="mini-btn primary" type="button" onClick={() => openPickupBids(shipment)}>
          Ver pujas
        </button>
      );
    }
    if (shipment.status === 'EN_TRANSITO' && canConfirmReception) {
      return <button className="mini-btn primary" type="button" onClick={() => openConfirm(shipment)}>Recibir</button>;
    }
    if (shipment.status === 'DEVOLUCION' && canConfirmReception) {
      return (
        <button className="mini-btn primary return-btn" type="button" onClick={() => openReturnQr(shipment)}>
          Devolver
        </button>
      );
    }
    if (shipment.status === 'INCIDENTE' || shipment.status === 'NO_ENTREGADO') {
      return <button className="mini-btn incident-btn" type="button" onClick={() => openIncident(shipment)}>Detalles</button>;
    }
    if (shipment.status === 'ENTREGADO') {
      return (
        <>
          <button className="mini-btn" type="button" onClick={() => openReceipt(shipment)}>Ver recibo</button>
          {shipment.carrier_id && (
            shipment.my_rating != null
              ? <span className="package-rated">⭐ Calificado {Number(shipment.my_rating).toFixed(1)}</span>
              : <button className="mini-btn" type="button" onClick={() => openActorRating(shipment)}>⭐ Calificar</button>
          )}
        </>
      );
    }
    return null;
  };

  const renderRoute = (shipment: VisibleShipment) => {
    const origin = shipment.origin || 'Sin origen';
    const destination = shipment.destination || 'Sin destino';
    return (
      <div
        className="package-route receptor-route-stack"
        data-tracking-id={shipment.id}
        role="button"
        tabIndex={0}
        aria-label={`Abrir seguimiento del envío ${shipment.code || ''}`}
        title={`Recogida: ${origin} → Entrega: ${destination}\n${TRACKING_ROUTE_TOOLTIP}`}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          openTracking(shipment);
        }}
        onKeyDown={event => activateWithKeyboard(event, () => openTracking(shipment))}
      >
        <span className="package-route-origin">
          <PinIcon />
          <span className="package-route-text">{origin}</span>
        </span>
        <span className="package-route-dest">
          <span className="package-route-arrow">→</span>
          <PinIcon />
          <span className="package-route-text">{destination}</span>
        </span>
      </div>
    );
  };

  const renderChatButton = (shipment: VisibleShipment) => (
    <button
      className="chat-icon-btn receptor-chat-btn"
      type="button"
      data-chat-shipment={shipment.id}
      aria-label={`Abrir chat del envío ${shipment.code}`}
      title="Abrir chat"
      onClick={() => openChat(shipment)}
    >
      <ChatIcon />
    </button>
  );

  const emptyText = searchQuery.trim()
    ? 'No hay envíos que coincidan con la búsqueda.'
    : RECEPTOR_FILTERS[activeFilter].empty;

  return (
    <div className={`dashboard-receptor-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="receptorToast" role="status" aria-live="polite">
        <CheckIcon />
        <span id="receptorToastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      {returnQrShipment && (
        <ReturnQrModal
          shipment={returnQrShipment}
          onClose={() => setReturnQrShipment(null)}
          onValidate={validateReturnQr}
        />
      )}

      {returnWarning && (
        <ReturnWarningModal
          title="Devolución pendiente"
          message={returnWarning}
          onClose={() => setReturnWarning(null)}
        />
      )}

      <main className="main-container">
        <div className="page-header" hidden>
          <h1>Panel del Receptor</h1>
          <p>Monitorea tus paquetes en camino y gestiona tus recepciones</p>
        </div>

        <section className="packages-section">
          <div className="glass-card">
            <div className="packages-header">
              <div className="section-title receptor-list-title">
                <span className="icon">📦</span>
                <span id="receptorPackagesTitle">ENVIOS PENDIENTES POR RECIBIR</span>
                <DashboardChatbotTools context={DASHBOARD_CHATBOT_CONTEXTS.receptor} />
              </div>
              <div className="receptor-filter-group">
                <label className="receptor-filter-label" htmlFor="receptorCarrierFilter">Transportador</label>
                <select
                  className="receptor-filter-select"
                  id="receptorCarrierFilter"
                  value={carrierFilter}
                  onChange={event => setCarrierFilter(event.target.value)}
                >
                  <option value="all">Todos</option>
                  {carriers.map(carrier => (
                    <option key={carrier} value={carrier}>{carrier}</option>
                  ))}
                </select>
              </div>
              <div className="receptor-filter-group">
                <label className="receptor-filter-label" htmlFor="receptorSortSelect">Ordenar por</label>
                <select
                  className="receptor-filter-select"
                  id="receptorSortSelect"
                  value={sortKey}
                  onChange={event => handleSortSelect(event.target.value)}
                >
                  {RECEPTOR_SORT_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="packages-body" id="receptorPackagesBody">
              <table className="packages-table receptor-packages-table">
                <colgroup>
                  <col style={{ width: '7.5%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '24.5%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '7.5%' }} />
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '10.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '4.5%' }} />
                </colgroup>
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map(column => {
                      const active = sortKey === column.key;
                      return (
                        <th
                          key={column.key}
                          className={`sortable${active ? ' active' : ''}`}
                          scope="col"
                          role="columnheader"
                          tabIndex={0}
                          aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                          onClick={() => toggleSort(column.key)}
                          onKeyDown={event => activateWithKeyboard(event, () => toggleSort(column.key))}
                        >
                          <span className="sort-label">{column.label}</span>
                          <span className="sort-indicator" aria-hidden="true">{active ? (sortAsc ? '▲' : '▼') : ''}</span>
                        </th>
                      );
                    })}
                    <th scope="col">Chat</th>
                  </tr>
                </thead>
                <tbody id="receptorPackagesTableBody">
                  {filteredShipments.length === 0 ? (
                    <tr className="packages-empty-row">
                      <td colSpan={10}>{emptyText}</td>
                    </tr>
                  ) : filteredShipments.map(shipment => {
                    const alertRow = shipment.status === 'INCIDENTE' || shipment.status === 'NO_ENTREGADO';
                    return (
                      <tr
                        key={shipment.id}
                        className={alertRow ? 'row-incident' : undefined}
                        data-status={shipment.status}
                        data-shipment-id={shipment.id}
                      >
                        <td>
                          <span
                            className="package-id"
                            data-timeline-id={shipment.id}
                            role="button"
                            tabIndex={0}
                            title="Abrir timeline del envío"
                            onClick={event => {
                              event.preventDefault();
                              event.stopPropagation();
                              openTimeline(shipment);
                            }}
                            onKeyDown={event => activateWithKeyboard(event, () => openTimeline(shipment))}
                          >
                            {shipment.code || 'Sin código'}
                          </span>
                        </td>
                        <td><span className="receptor-sender-name">{shipment.sender_name || 'Sin asignar'}</span></td>
                        <td className="receptor-route-cell">{renderRoute(shipment)}</td>
                        <td><span className="receptor-carrier-name">{shipment.carrier_name || 'Sin asignar'}</span></td>
                        <td className="receptor-freight"><span className="price">{receptorFreight(shipment)}</span></td>
                        <td><span className="receptor-payment">{receptorPaymentLabel(shipment)}</span></td>
                        <td className="receptor-date">{formatReceptorDate(shipment.suggested_delivery_at)}</td>
                        <td>
                          <div className="receptor-process-cell">
                            <StatusBadge status={shipment.status} />
                            {renderProcessActions(shipment)}
                          </div>
                        </td>
                        <td className="receptor-date">
                          <span
                            title={`${shipment.sender_name || 'Remitente no registrado'}${shipment.sender_email ? `\n${shipment.sender_email}` : ''}`}
                          >
                            {formatReceptorDate(shipment.created_at)}
                          </span>
                        </td>
                        <td className="receptor-chat-cell">{renderChatButton(shipment)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="packages-mobile" id="receptorPackagesMobile">
                {filteredShipments.length === 0 ? (
                  <p className="packages-empty-mobile">{emptyText}</p>
                ) : filteredShipments.map(shipment => {
                  const alertCard = shipment.status === 'INCIDENTE' || shipment.status === 'NO_ENTREGADO';
                  return (
                    <article
                      key={shipment.id}
                      className={`package-card-mobile receptor-mobile-card${alertCard ? ' row-incident' : ''}`}
                      data-status={shipment.status}
                      data-shipment-id={shipment.id}
                    >
                      <div className="package-card-header">
                        <span
                          className="package-id package-card-id"
                          data-timeline-id={shipment.id}
                          role="button"
                          tabIndex={0}
                          title="Abrir timeline del envío"
                          onClick={event => {
                            event.preventDefault();
                            event.stopPropagation();
                            openTimeline(shipment);
                          }}
                          onKeyDown={event => activateWithKeyboard(event, () => openTimeline(shipment))}
                        >
                          {shipment.code || 'Sin código'}
                        </span>
                        <StatusBadge status={shipment.status} />
                      </div>
                      <div className="package-card-created">Creado: {formatReceptorDate(shipment.created_at)}</div>
                      <div className="package-card-dest">{renderRoute(shipment)}</div>
                      <div className="receptor-mobile-card-meta">
                        <span><strong>Remitente:</strong> {shipment.sender_name || 'Sin asignar'}</span>
                        <span><strong>Transportador:</strong> {shipment.carrier_name || 'Sin asignar'}</span>
                        <span><strong>Valor flete:</strong> {receptorFreight(shipment)}</span>
                        <span><strong>Forma pago:</strong> {receptorPaymentLabel(shipment)}</span>
                        <span><strong>Llegada estimada:</strong> {formatReceptorDate(shipment.suggested_delivery_at)}</span>
                      </div>
                      <div className="package-card-footer receptor-mobile-card-footer">
                        <span className="package-card-price">{receptorFreight(shipment)}</span>
                        <div className="receptor-mobile-actions">
                          {renderProcessActions(shipment)}
                          {renderChatButton(shipment)}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
