import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { getSession } from '../../../services/auth';
import {
  buildSenderShipmentSummary,
  loadSenderPackages,
  senderStatusSnapshot,
} from '../services/dashboardremitente.service';
import {
  SENDER_FILTER_MAP,
  SENDER_FILTER_STORAGE_KEY,
  SENDER_FILTER_TABS,
  SENDER_NAV_FILTER_MAP,
  SENDER_SORT_COLUMNS,
  SENDER_SORT_OPTIONS,
  SENDER_STATUS_POLL_MS,
  SENDER_VIEW_MODE_STORAGE_KEY,
  type SenderFilterKey,
  type SenderPackageViewModel,
  type SenderSortKey,
  type SenderViewMode,
} from '../models/dashboardremitente.model';
import DashboardChatbotTools from '../../chatbot/DashboardChatbotTools';
import { DASHBOARD_CHATBOT_CONTEXTS } from '../../chatbot/context';
import './dashboard-remitente.css';

type Props = { embedded?: boolean };
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

interface ShipmentNavigationDetail {
  shipmentId: string;
  code: string;
  origin: string;
  destination: string;
  transport: string;
  recipientName: string;
  status: string;
  createdAt: string;
  suggestedDeliveryAt: string | null;
  actualDeliveryAt: string | null;
}

const TRACKING_ROUTE_TOOLTIP = 'Haz clic para abrir el seguimiento del envío';

function readInitialSenderViewMode(): SenderViewMode {
  try {
    const stored = sessionStorage.getItem(SENDER_VIEW_MODE_STORAGE_KEY);
    if (stored === 'grid' || stored === 'list') return stored;
  } catch {
    // sessionStorage puede no estar disponible en navegación privada.
  }
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
    return 'grid';
  }
  return 'list';
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDeliveryDate(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = date.getHours();
  const suffix = hours >= 12 ? 'p.m.' : 'a.m.';
  const hour12 = hours % 12 || 12;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(hour12)}:${pad(date.getMinutes())} ${suffix}`;
}

function isExpired(value: string | null | undefined): boolean {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

function matchesSearch(pkg: SenderPackageViewModel, query: string): boolean {
  const term = query.trim().toLocaleLowerCase('es');
  if (!term) return true;
  return [
    pkg.id,
    pkg.origin,
    pkg.destination,
    pkg.recipientName,
    pkg.statusLabel,
    pkg.description,
    pkg.price,
    pkg.bidPrice,
  ].join(' ').toLocaleLowerCase('es').includes(term);
}

function sortPackages(
  rows: SenderPackageViewModel[],
  sortKey: SenderSortKey,
  sortAsc: boolean,
): SenderPackageViewModel[] {
  const get = (item: SenderPackageViewModel): string | number => {
    switch (sortKey) {
      case 'code':
        return item.id;
      case 'created': {
        const time = item.createdAt ? new Date(item.createdAt).getTime() : 0;
        return Number.isNaN(time) ? 0 : time;
      }
      case 'route':
        return `${item.origin} ${item.destination}`.toLowerCase();
      case 'recipient':
        return item.recipientName.toLowerCase();
      case 'status':
        return item.statusLabel;
      case 'delivery': {
        const time = item.deliveryAt ? new Date(item.deliveryAt).getTime() : 0;
        return Number.isNaN(time) ? 0 : time;
      }
      case 'bid': {
        const value = item.bidPrice === '---' ? NaN : Number(item.bidPrice.replace(/[^\d]/g, ''));
        return Number.isNaN(value) ? -1 : value;
      }
      default:
        return '';
    }
  };

  return [...rows].sort((a, b) => {
    const valueA = get(a);
    const valueB = get(b);
    if (valueA < valueB) return sortAsc ? -1 : 1;
    if (valueA > valueB) return sortAsc ? 1 : -1;
    return 0;
  });
}

function navigationDetail(pkg: SenderPackageViewModel): ShipmentNavigationDetail {
  return {
    shipmentId: pkg.shipmentId,
    code: pkg.id,
    origin: pkg.origin,
    destination: pkg.destination,
    transport: pkg.carrierName,
    recipientName: pkg.recipientName,
    status: pkg.statusCode,
    createdAt: pkg.createdAt,
    suggestedDeliveryAt: pkg.suggestedDeliveryAt,
    actualDeliveryAt: pkg.actualDeliveryAt,
  };
}

function dispatchShipmentEvent(eventName: string, detail: ShipmentNavigationDetail): void {
  if (!detail.shipmentId) return;
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
}

function isIncidentRow(pkg: SenderPackageViewModel): boolean {
  return pkg.status === 'incidente' || pkg.status === 'no-entregado';
}

function readStoredSenderFilter(): SenderFilterKey {
  try {
    const stored = sessionStorage.getItem(SENDER_FILTER_STORAGE_KEY);
    if (stored && Object.prototype.hasOwnProperty.call(SENDER_FILTER_MAP, stored)) {
      return stored as SenderFilterKey;
    }
  } catch {
    // sessionStorage puede no estar disponible en algunos navegadores.
  }
  return 'all';
}

function DeliveryBadge({ value }: { value: string | null }) {
  const text = formatDeliveryDate(value);
  return isExpired(value)
    ? <span className="delivery-expired-badge">{text}</span>
    : <span className="package-date">{text}</span>;
}

function RouteIcons() {
  return (
    <>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    </>
  );
}

export default function DashBoardRemitentePage({ embedded = false }: Props) {
  const navigate = useNavigate();
  const [packages, setPackages] = useState<SenderPackageViewModel[]>([]);
  const [filter, setFilter] = useState<SenderFilterKey>(readStoredSenderFilter);
  const [recipientFilter, setRecipientFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SenderSortKey>('created');
  const [sortAsc, setSortAsc] = useState(false);
  const [viewMode, setViewModeState] = useState<SenderViewMode>(readInitialSenderViewMode);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<ToastState>(null);

  const packagesRef = useRef<SenderPackageViewModel[]>([]);
  const lastStatusSignatureRef = useRef('');
  const statusRefreshInFlightRef = useRef(false);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(SENDER_FILTER_STORAGE_KEY, filter);
    } catch {
      // sessionStorage puede no estar disponible en algunos navegadores.
    }
    window.dispatchEvent(new CustomEvent('sender-filter-changed', { detail: { filter } }));
  }, [filter]);

  const loadPackages = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    const session = getSession();
    if (!session) {
      if (!silent) showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }

    try {
      const nextPackages = await loadSenderPackages(session);
      const nextStatusSignature = senderStatusSnapshot(nextPackages);
      if (silent && nextStatusSignature === lastStatusSignatureRef.current) return;

      packagesRef.current = nextPackages;
      lastStatusSignatureRef.current = nextStatusSignature;
      setPackages(nextPackages);
      window.dispatchEvent(new CustomEvent('sender-shipments-summary', {
        detail: buildSenderShipmentSummary(nextPackages),
      }));
    } catch (error) {
      console.warn('No fue posible cargar los envíos del remitente:', error);
      if (silent) return;
      const reason = String((error as Error | undefined)?.message || error);
      if (reason.includes('401') || /sesi[oó]n|autentic|autoriz|token|expir/i.test(reason)) {
        showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      } else {
        showToast('No fue posible cargar los envíos', 'error');
      }
    }
  }, [showToast]);

  const validateShipmentStatuses = useCallback(async () => {
    if (statusRefreshInFlightRef.current || document.hidden) return;
    statusRefreshInFlightRef.current = true;
    try {
      await loadPackages({ silent: true });
    } finally {
      statusRefreshInFlightRef.current = false;
    }
  }, [loadPackages]);

  useEffect(() => {
    const homeSearchInput = document.getElementById('homeSearch') as HTMLInputElement | null;
    setSearchQuery(homeSearchInput?.value || '');

    const onHomeSearchInput = () => setSearchQuery(homeSearchInput?.value || '');
    const onRefreshSenderShipments = () => {
      setRecipientFilter('all');
      setFilter('all');
      void loadPackages();
    };
    const onApplySenderFilter = (event: Event) => {
      const key = (event as CustomEvent<{ filter?: string }>).detail?.filter || 'all';
      setFilter(SENDER_NAV_FILTER_MAP[key] || 'all');
    };
    const onVisibilityChange = () => {
      if (!document.hidden) void validateShipmentStatuses();
    };
    const onWindowFocus = () => { void validateShipmentStatuses(); };

    homeSearchInput?.addEventListener('input', onHomeSearchInput);
    homeSearchInput?.addEventListener('search', onHomeSearchInput);
    window.addEventListener('refresh-sender-shipments', onRefreshSenderShipments);
    window.addEventListener('apply-sender-filter', onApplySenderFilter);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    void loadPackages();
    const statusPollTimer = window.setInterval(() => { void validateShipmentStatuses(); }, SENDER_STATUS_POLL_MS);

    return () => {
      window.clearInterval(statusPollTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('refresh-sender-shipments', onRefreshSenderShipments);
      window.removeEventListener('apply-sender-filter', onApplySenderFilter);
      homeSearchInput?.removeEventListener('input', onHomeSearchInput);
      homeSearchInput?.removeEventListener('search', onHomeSearchInput);
      if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadPackages, validateShipmentStatuses]);

  const recipientNames = useMemo(() => {
    return Array.from(new Set(
      packages
        .map(pkg => pkg.recipientName)
        .filter(name => name && name !== '---'),
    )).sort((a, b) => a.localeCompare(b, 'es'));
  }, [packages]);

  useEffect(() => {
    if (recipientFilter !== 'all' && !recipientNames.includes(recipientFilter)) {
      setRecipientFilter('all');
    }
  }, [recipientFilter, recipientNames]);

  const summary = useMemo(() => buildSenderShipmentSummary(packages), [packages]);

  const visiblePackages = useMemo(() => {
    const allowedStatuses = SENDER_FILTER_MAP[filter] || SENDER_FILTER_MAP.all;
    let filtered = packages.filter(pkg => allowedStatuses.includes(pkg.status));
    if (recipientFilter !== 'all') {
      filtered = filtered.filter(pkg => pkg.recipientName === recipientFilter);
    }
    if (searchQuery.trim()) {
      filtered = filtered.filter(pkg => matchesSearch(pkg, searchQuery));
    }
    return sortPackages(filtered, sortKey, sortAsc);
  }, [packages, filter, recipientFilter, searchQuery, sortKey, sortAsc]);

  const openTimeline = useCallback((identifier: string) => {
    const pkg = packagesRef.current.find(item => item.id === identifier || item.shipmentId === identifier);
    if (!pkg?.shipmentId) {
      showToast(`No se encontró el envío ${identifier}`, 'error');
      return;
    }
    dispatchShipmentEvent('open-shipment-timeline', navigationDetail(pkg));
  }, [showToast]);

  const openReceipt = useCallback((identifier: string) => {
    const pkg = packagesRef.current.find(item => item.id === identifier || item.shipmentId === identifier);
    if (!pkg?.shipmentId) {
      showToast(`No se encontró el envío ${identifier}`, 'error');
      return;
    }
    dispatchShipmentEvent('open-shipment-receipt', navigationDetail(pkg));
  }, [showToast]);

  const openTracking = useCallback((shipmentId: string) => {
    const pkg = packagesRef.current.find(item => String(item.shipmentId) === String(shipmentId));
    if (!pkg) return;
    dispatchShipmentEvent('open-shipment-tracking', navigationDetail(pkg));
  }, []);

  const openChat = useCallback((packageId: string) => {
    const pkg = packagesRef.current.find(item => item.id === packageId);
    if (!pkg?.shipmentId) {
      showToast(`No se encontró el envío ${packageId}`, 'error');
      return;
    }
    const params = new URLSearchParams({ shipment: String(pkg.shipmentId), locked: '1' });
    navigate(`/app/chat?${params.toString()}`);
  }, [navigate, showToast]);

  const handleAction = useCallback((action: string, id: string) => {
    const pkg = packagesRef.current.find(item => item.id === id);

    if (action === 'Recogida') {
      if (!pkg?.shipmentId) {
        showToast(`No se encontró el envío ${id}`, 'error');
        return;
      }
      // Regenera el QR del envío con el transportador asignado.
      window.dispatchEvent(new CustomEvent('open-shipment-qr', {
        detail: { shipmentId: pkg.shipmentId, code: pkg.id },
      }));
      return;
    }

    if (action === 'Recibir Devolución') {
      if (!pkg?.shipmentId) {
        showToast(`No se encontró el envío ${id}`, 'error');
        return;
      }
      window.dispatchEvent(new CustomEvent('open-scan-panel', {
        detail: {
          shipmentId: pkg.shipmentId,
          code: pkg.id,
          mode: 'return-delivery',
        },
      }));
      return;
    }

    if (action === 'Cerrar Envío') {
      if (!pkg?.shipmentId) {
        showToast(`No se encontró el envío ${id}`, 'error');
        return;
      }
      openTimeline(pkg.id);
      return;
    }

    if (action === 'Ver Pujas') {
      if (!pkg) {
        showToast(`No se encontró el envío ${id}`, 'error');
        return;
      }
      // Abre la vista de pujas recibidas como ruta del menú principal (/app/pujas).
      window.dispatchEvent(new CustomEvent('open-pujas-view', {
        detail: {
          shipmentId: pkg.shipmentId,
          code: pkg.id,
          origin: pkg.origin || 'Origen',
          destination: pkg.destination || 'Destino',
          weight: pkg.weight != null ? String(pkg.weight) : undefined,
          description: pkg.description || undefined,
          declaredValue: pkg.price !== '---' ? pkg.price : undefined,
          currency: 'COP',
          deliveryAt: pkg.suggestedDeliveryAt || pkg.deliveryAt || null,
        },
      }));
      return;
    }

    if (action === 'Ver Recibo') {
      openReceipt(id);
      return;
    }

    if (action === 'Detalles' && pkg && (pkg.status === 'incidente' || pkg.status === 'no-entregado')) {
      window.dispatchEvent(new CustomEvent('open-shipment-incident', {
        detail: {
          shipmentId: pkg.shipmentId,
          code: pkg.id,
          readOnly: true,
        },
      }));
      return;
    }

    const messages: Record<string, string> = {
      'Ver QR': `Generando código QR para ${id}`,
      'Ver Recibo': `Abriendo recibo de ${id}`,
      'Detalles': `Mostrando detalles de ${id}`,
      'Editar': `Editando paquete ${id}`,
    };
    showToast(messages[action] || `Acción: ${action}`, 'info');
  }, [openReceipt, openTimeline, showToast]);

  const changeViewMode = (mode: SenderViewMode) => {
    setViewModeState(mode);
    try {
      sessionStorage.setItem(SENDER_VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // sessionStorage puede no estar disponible en navegación privada.
    }
  };

  const handleSortColumn = (key: SenderSortKey) => {
    if (sortKey === key) {
      setSortAsc(current => !current);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleGridSortChange = (value: SenderSortKey) => {
    setSortKey(value);
    setSortAsc(value !== 'created');
  };

  const activateOnKey = (action: () => void) => (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  const stopAndRun = (action: () => void) => (event: ReactMouseEvent<HTMLElement>) => {
    event.stopPropagation();
    action();
  };

  const renderActionButton = (pkg: SenderPackageViewModel) => {
    if (!pkg.action) return null;
    const className = pkg.action === 'Ver Pujas'
      ? 'package-action-btn primary'
      : `mini-btn ${pkg.actionType === 'primary' ? 'primary' : ''}`.trim();
    return (
      <button
        type="button"
        className={className}
        data-action={pkg.action}
        data-id={pkg.id}
        onClick={stopAndRun(() => handleAction(pkg.action, pkg.id))}
      >
        {pkg.action}
      </button>
    );
  };

  const renderChatButton = (pkg: SenderPackageViewModel) => {
    if (pkg.status === 'entregado') return null;
    return (
      <button
        type="button"
        className="chat-icon-btn chat-trigger"
        data-id={pkg.id}
        aria-label={`Abrir chat de la entrega ${pkg.id}`}
        title="Abrir chat"
        onClick={stopAndRun(() => openChat(pkg.id))}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
        </svg>
      </button>
    );
  };

  const renderStatus = (pkg: SenderPackageViewModel) => (
    <>
      <span className={`status-badge ${pkg.status}`}>
        <span className="status-dot" />
        {pkg.statusLabel}
      </span>
      <span className={`shipment-service-label ${pkg.serviceType}`}>{pkg.serviceLabel}</span>
    </>
  );

  const renderRoute = (pkg: SenderPackageViewModel, className: string, withIcons: boolean) => {
    const arrowClass = className.includes('package-grid-route') ? 'arrow' : 'package-route-arrow';
    return (
      <div
        className={className}
        data-tracking-id={pkg.shipmentId}
        role="button"
        tabIndex={0}
        aria-label={`Abrir seguimiento del envío ${pkg.id}`}
        title={`Recogida: ${pkg.origin} → Entrega: ${pkg.destination}\n${TRACKING_ROUTE_TOOLTIP}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          openTracking(pkg.shipmentId);
        }}
        onKeyDown={activateOnKey(() => openTracking(pkg.shipmentId))}
      >
        <span className="package-route-origin">
          {withIcons ? <RouteIcons /> : null}
          {pkg.origin}
        </span>
        <span className={arrowClass}>→</span>
        <span className="package-route-dest">
          {withIcons ? <RouteIcons /> : null}
          {pkg.destination}
        </span>
      </div>
    );
  };

  const renderTimelineId = (pkg: SenderPackageViewModel, className: string) => (
    <span
      className={className}
      data-timeline-id={pkg.id}
      role="button"
      tabIndex={0}
      title="Abrir timeline del envío"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        openTimeline(pkg.id);
      }}
      onKeyDown={activateOnKey(() => openTimeline(pkg.id))}
    >
      {pkg.id}
    </span>
  );

  return (
    <div className={`dashboard-remitente-page${embedded ? ' embedded' : ''}`}>
      {/* Animated background */}
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      {/* Toast */}
      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      {/* Main content */}
      <main className="main-container" style={{ width: '100%', maxWidth: '100%', paddingTop: 5 }}>
        <div id="senderDashboardTitle" className="page-header" hidden style={{ display: 'none' }}>
          <h1>Panel del Remitente</h1>
          <p>Gestiona tus envíos y seguimiento en tiempo real</p>
        </div>

        <section className="packages-section">
          <div className="glass-card">
            <div className="packages-header">
              <div className="section-title" style={{ marginBottom: 0 }}>
                <span className="icon">📦</span>
                <span>Mis Paquetes Activos</span>
                <DashboardChatbotTools context={DASHBOARD_CHATBOT_CONTEXTS.remitente} />
              </div>

              <div className="filter-tabs" id="senderFilterTabs">
                {SENDER_FILTER_TABS.map(tab => (
                  <button
                    key={tab.filter}
                    type="button"
                    className={`filter-tab${filter === tab.filter ? ' active' : ''}`}
                    data-filter={tab.filter}
                    onClick={() => setFilter(tab.filter)}
                  >
                    {tab.label} <span className="filter-count" data-count={tab.countKey}>{summary[tab.countKey]}</span>
                  </button>
                ))}
              </div>

              <div className="recipient-filter-wrap">
                <label className="grid-sort-label" htmlFor="recipientFilterSelect">Filtrar Destinatario</label>
                <select
                  className="grid-sort-select"
                  id="recipientFilterSelect"
                  value={recipientFilter}
                  onChange={(event) => setRecipientFilter(event.target.value || 'all')}
                >
                  <option value="all">Todos</option>
                  {recipientNames.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              <div className={`grid-sort-wrap${viewMode === 'grid' ? ' visible' : ''}`}>
                <label className="grid-sort-label" htmlFor="gridSortSelect">Ordenar por</label>
                <select
                  className="grid-sort-select"
                  id="gridSortSelect"
                  value={sortKey}
                  onChange={(event) => handleGridSortChange(event.target.value as SenderSortKey)}
                >
                  {SENDER_SORT_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div className="filter-select-wrap" id="senderFilterMobile">
                <label className="filter-select-label" htmlFor="stateFilterSelect">Filtrar por estado</label>
                <div className="filter-select-box">
                  <select
                    className="filter-select"
                    id="stateFilterSelect"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value as SenderFilterKey)}
                  >
                    <option value="all">Todos</option>
                    <option value="puja">En Puja</option>
                    <option value="recogida">Pendiente recogida</option>
                    <option value="asignado">Asignado</option>
                    <option value="preferente">Preferentes</option>
                    <option value="transito">En Tránsito</option>
                    <option value="entregado">Entregados</option>
                    <option value="alerta">Alertas</option>
                  </select>
                  <svg className="filter-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>

              <div className="view-switch" id="viewSwitch" role="group" aria-label="Cambiar vista">
                <button
                  className={`view-switch-btn${viewMode === 'list' ? ' active' : ''}`}
                  id="viewListBtn"
                  type="button"
                  aria-pressed={viewMode === 'list'}
                  title="Vista lista"
                  onClick={() => changeViewMode('list')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </svg>
                </button>
                <button
                  className={`view-switch-btn${viewMode === 'grid' ? ' active' : ''}`}
                  id="viewGridBtn"
                  type="button"
                  aria-pressed={viewMode === 'grid'}
                  title="Vista cuadrícula"
                  onClick={() => changeViewMode('grid')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="packages-body">
              {/* Desktop table */}
              <table className="packages-table" hidden={viewMode === 'grid'}>
                <thead>
                  <tr>
                    {SENDER_SORT_COLUMNS.map(column => {
                      const active = sortKey === column.key;
                      return (
                        <th
                          key={column.key}
                          className={`sortable${active ? ' active' : ''}`}
                          data-sort={column.key}
                          scope="col"
                          role="columnheader"
                          tabIndex={0}
                          aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                          onClick={() => handleSortColumn(column.key)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleSortColumn(column.key);
                            }
                          }}
                        >
                          <span className="sort-label">{column.label}</span>
                          <span className="sort-indicator" aria-hidden="true">
                            {active ? (sortAsc ? '▲' : '▼') : ''}
                          </span>
                        </th>
                      );
                    })}
                    <th>Acción</th>
                    <th>Chat</th>
                  </tr>
                </thead>
                <tbody id="packagesTableBody">
                  {visiblePackages.length === 0 ? (
                    <tr className="packages-empty-row">
                      <td colSpan={9}>No hay envíos para el filtro seleccionado.</td>
                    </tr>
                  ) : visiblePackages.map(pkg => (
                    <tr key={pkg.shipmentId} className={isIncidentRow(pkg) ? 'row-incident' : undefined} data-status={pkg.status}>
                      <td>{renderTimelineId(pkg, 'package-id')}</td>
                      <td>
                        <span
                          className="package-date"
                          title={`${pkg.senderName || 'Remitente no registrado'}${pkg.senderEmail ? `\n${pkg.senderEmail}` : ''}`}
                        >
                          {formatDate(pkg.createdAt)}
                        </span>
                      </td>
                      <td>{renderRoute(pkg, 'package-route', true)}</td>
                      <td>
                        <span className="recipient-name">{pkg.recipientName}</span>
                        {pkg.recipientNotRegistered ? <span className="recipient-unregistered-badge">Receptor no registrado</span> : null}
                      </td>
                      <td>
                        <div className="status-stack">{renderStatus(pkg)}</div>
                      </td>
                      <td><DeliveryBadge value={pkg.deliveryAt} /></td>
                      <td>
                        <span className={`price${pkg.bidPrice === '---' ? ' empty' : ''}`}>{pkg.bidPrice}</span>
                      </td>
                      <td>
                        <div className="action-cell">{renderActionButton(pkg)}</div>
                      </td>
                      <td>{renderChatButton(pkg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile cards */}
              <div className="packages-mobile" id="packagesMobile" hidden={viewMode === 'grid'}>
                {visiblePackages.length === 0 ? (
                  <p className="packages-empty-mobile">No hay envíos para el filtro seleccionado.</p>
                ) : visiblePackages.map(pkg => (
                  <div key={pkg.shipmentId} className={`package-card-mobile${isIncidentRow(pkg) ? ' row-incident' : ''}`} data-status={pkg.status}>
                    <div className="package-card-header">
                      {renderTimelineId(pkg, 'package-id package-card-id')}
                      <div className="package-card-status">{renderStatus(pkg)}</div>
                    </div>
                    <div className="package-card-created">Creado: {formatDate(pkg.createdAt)}</div>
                    <div className="package-card-dest">
                      {renderRoute(pkg, 'package-route', false)}
                    </div>
                    <div className="package-card-recipient">
                      <span className="recipient-name">{pkg.recipientName}</span>
                      {pkg.recipientNotRegistered ? <span className="recipient-unregistered-badge">Receptor no registrado</span> : null}
                    </div>
                    <div className="package-card-footer">
                      <span className="package-card-date"><DeliveryBadge value={pkg.deliveryAt} /></span>
                      <span className="package-card-price">{pkg.bidPrice}</span>
                      {renderActionButton(pkg)}
                      {renderChatButton(pkg)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Grid view */}
              <div className="packages-grid" id="packagesGrid" hidden={viewMode === 'list'}>
                {visiblePackages.length === 0 ? (
                  <p className="packages-empty-mobile">No hay envíos para el filtro seleccionado.</p>
                ) : visiblePackages.map(pkg => (
                  <div key={pkg.shipmentId} className={`package-grid-card${isIncidentRow(pkg) ? ' row-incident' : ''}`} data-status={pkg.status}>
                    <div className="package-grid-top">
                      {renderTimelineId(pkg, 'package-id package-grid-id')}
                      <div className="package-grid-status">{renderStatus(pkg)}</div>
                    </div>
                    <div className="package-grid-created">Creación: {formatDate(pkg.createdAt)}</div>
                    {renderRoute(pkg, 'package-grid-route', false)}
                    <div className="package-grid-recipient">
                      <span className="recipient-name">{pkg.recipientName}</span>
                      {pkg.recipientNotRegistered ? <span className="recipient-unregistered-badge">Receptor no registrado</span> : null}
                    </div>
                    <div className="package-grid-meta">
                      <span className="package-grid-date"><DeliveryBadge value={pkg.deliveryAt} /></span>
                      <span className={`package-grid-price${pkg.bidPrice === '---' ? ' empty' : ''}`}>{pkg.bidPrice}</span>
                    </div>
                    <div className="package-grid-actions">
                      {renderActionButton(pkg)}
                      {renderChatButton(pkg)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
