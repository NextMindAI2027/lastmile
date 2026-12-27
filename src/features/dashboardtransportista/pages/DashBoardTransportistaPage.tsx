import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import EntregaTercero, { type ThirdPartyDeliveryTarget } from '../../entregatercero/components/EntregaTercero';
import { getSession, type AuthSession, type MyBid, type VisibleShipment } from '../../../services/auth';
import { dashboardtransportistaService } from '../services/dashboardtransportista.service';
import DeliveryNotCompletedModal from '../components/DeliveryNotCompletedModal';
import DeliveryQrModal from '../components/DeliveryQrModal';
import ReturnQrModal from '../../dashboardreceptor/components/ReturnQrModal';
import DeliverySummaryModal from '../components/DeliverySummaryModal';
import PackageRoute from '../components/PackageRoute';
import ShipmentActionIcons from '../components/ShipmentActionIcons';
import StatusBadge from '../components/StatusBadge';
import TimelineId from '../components/TimelineId';
import {
  CheckIcon,
  ChevronDownIcon,
  GridViewIcon,
  ListViewIcon,
} from '../components/icons';
import type {
  AvailableSortKey,
  BidSortKey,
  DeliveryQrData,
  DeliverySummaryData,
  ShipmentNavigationDetail,
  SortState,
  TransportistaListOrder,
  TransportistaNavFilter,
  TransportistaToast,
  TransportistaToastType,
  TransportistaViewMode,
} from '../models/dashboardtransportista.model';
import {
  UNKNOWN_RECIPIENT,
  buildShipmentNavigationDetail,
  formatDate,
  formatDeclaredValue,
  formatDistance,
  formatMoney,
  matchesBidSearch,
  matchesShipmentSearch,
  mergeShipments,
  normalizeShipmentState,
  openShipmentTimeline,
  openShipmentTracking,
  parseEstimatedDuration,
  sortRows,
  uniqueRecipients,
  uniqueStatuses,
} from '../utils/dashboardtransportista.helpers';
import DashboardChatbotTools from '../../chatbot/DashboardChatbotTools';
import { DASHBOARD_CHATBOT_CONTEXTS } from '../../chatbot/context';
import './dashboard-transportista.css';

type Props = { embedded?: boolean };
type ActiveDelivery = ThirdPartyDeliveryTarget & { session: AuthSession };

const STATUS_POLL_MS = 15000;
const MY_BIDS_VIEW_STORAGE_KEY = 'entrega-chain.carrier-bids-view';
const AVAILABLE_VIEW_STORAGE_KEY = 'entrega-chain.carrier-available-view';
const DELIVERY_RECEPTION_PENDING_MESSAGE = 'El envío no ha sido recibido por el destinatario';

const NAV_FILTER_STATES: Record<Exclude<TransportistaNavFilter, 'all'>, string[]> = {
  puja: ['EN_PUJA'],
  transito: ['EN_TRANSITO', 'DEVOLUCION', 'DEVOLUCION_EN_TRANSITO'],
  pendiente: ['ASIGNADA', 'ASIGNADA_PREFERENTE', 'PENDIENTE_RECOGIDA'],
  entregado: ['ENTREGADO', 'DEVOLUCION_RECIBIDA'],
  alerta: ['INCIDENTE'],
};

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'En Puja',
  EN_TRANSITO: 'En Tránsito',
  INCIDENTE: 'Incidente',
  NO_ENTREGADO: 'No Entregado',
  DEVOLUCION: 'Devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  ENTREGADO: 'Entregado',
  ASIGNADA: 'Asignada',
  ASIGNADA_PREFERENTE: 'Asignada preferente',
  CANCELADA: 'Cancelada',
};

const WEIGHT_FILTERS: Record<string, (item: VisibleShipment) => boolean> = {
  all: () => true,
  leve: item => Number(item.weight_kg) <= 5,
  medio: item => Number(item.weight_kg) > 5 && Number(item.weight_kg) <= 20,
  pesado: item => Number(item.weight_kg) > 20,
};

const BID_STATUS_UI: Record<string, { className: string; label: string }> = {
  OFRECIDA: { className: 'ofr', label: 'OFRECIDA' },
  ACEPTADA: { className: 'aceptada', label: 'ACEPTADA' },
  RECHAZADA: { className: 'rechazada', label: 'RECHAZADA' },
};

const SHIPMENT_STATUS_UI: Record<string, { className: string; label: string }> = {
  PENDIENTE_RECOGIDA: { className: 'aceptada', label: 'PEND. RECOGIDA' },
  ASIGNADA: { className: 'aceptada', label: 'ASIGNADA' },
  ASIGNADA_PREFERENTE: { className: 'aceptada', label: 'ASIGNADA' },
  EN_TRANSITO: { className: 'transito', label: 'EN TRÁNSITO' },
  INCIDENTE: { className: 'incidente', label: 'INCIDENTE' },
  NO_ENTREGADO: { className: 'no-entregado', label: 'NO ENTREGADO' },
  DEVOLUCION: { className: 'no-entregado', label: 'DEVOLUCIÓN' },
  DEVOLUCION_EN_TRANSITO: { className: 'transito', label: 'DEVOLUCIÓN EN TRÁNSITO' },
  DEVOLUCION_RECIBIDA: { className: 'entregado', label: 'DEVOLUCIÓN RECIBIDA' },
  ENTREGADO: { className: 'entregado', label: 'ENTREGADO' },
  CANCELADA: { className: 'rechazada', label: 'CANCELADA' },
};

const SHIPMENT_STATUS_FILTERS = ['EN_TRANSITO', 'PENDIENTE_RECOGIDA', 'INCIDENTE', 'DEVOLUCION', 'DEVOLUCION_EN_TRANSITO', 'DEVOLUCION_RECIBIDA', 'ENTREGADO'];

const BID_STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'OFRECIDA', label: 'Ofrecidas' },
  { value: 'ACEPTADA', label: 'Aceptadas' },
  { value: 'RECHAZADA', label: 'Rechazadas' },
  { value: 'EN_TRANSITO', label: 'EN TRÁNSITO' },
  { value: 'PENDIENTE_RECOGIDA', label: 'PEND. RECOGIDA' },
  { value: 'INCIDENTE', label: 'INCIDENTE' },
  { value: 'DEVOLUCION', label: 'DEVOLUCIÓN' },
  { value: 'DEVOLUCION_EN_TRANSITO', label: 'DEVOLUCIÓN EN TRÁNSITO' },
  { value: 'DEVOLUCION_RECIBIDA', label: 'DEVOLUCIÓN RECIBIDA' },
  { value: 'ENTREGADO', label: 'ENTREGADO' },
];

const AVAILABLE_SORT_KEYS: Record<AvailableSortKey, (item: VisibleShipment) => string | number | null> = {
  code: item => item.code,
  created: item => new Date(item.created_at || 0).getTime(),
  route: item => `${item.origin} ${item.destination}`,
  distance: item => (item.distancia_km == null ? NaN : Number(item.distancia_km)),
  weight: item => Number(item.weight_kg),
  value: item => (item.declared_value == null ? NaN : Number(item.declared_value)),
  delivery: item => {
    const raw = item.actual_delivery_at || item.suggested_delivery_at;
    return raw ? new Date(raw).getTime() : NaN;
  },
};

const BID_SORT_KEYS: Record<BidSortKey, (bid: MyBid) => string | number | null> = {
  code: bid => String(bid.shipment_code || ''),
  created: bid => new Date(bid.shipment_created_at || 0).getTime(),
  route: bid => `${bid.origin || ''} ${bid.destination || ''}`,
  amount: bid => Number(bid.amount),
  status: bid => String(bid.status || ''),
  bidDate: bid => new Date(bid.created_at || 0).getTime(),
  desiredDelivery: bid => new Date(bid.shipment_suggested_delivery_at || 0).getTime(),
};

function toNavFilter(value: string | null | undefined): TransportistaNavFilter {
  return value === 'all' || (value && Object.prototype.hasOwnProperty.call(NAV_FILTER_STATES, value))
    ? value as TransportistaNavFilter
    : 'all';
}

function readActiveNavFilter(): TransportistaNavFilter {
  if (typeof document === 'undefined') return 'all';
  const active = document.querySelector<HTMLElement>(
    '#stateFilterDesktop .nav-pill.active, #stateFilterMobile .nav-dropdown-item.active',
  );
  return toNavFilter(active?.dataset.filter);
}

function readStoredView(key: string): TransportistaViewMode {
  try {
    const stored = sessionStorage.getItem(key);
    if (stored === 'grid' || stored === 'list') return stored;
  } catch {
    // sessionStorage puede estar bloqueado; se usa el valor por defecto.
  }
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
    return 'grid';
  }
  return 'list';
}

function matchesNavShipmentFilter(status: string, filter: TransportistaNavFilter): boolean {
  if (filter === 'all') return true;
  const states = NAV_FILTER_STATES[filter];
  return !states || states.includes(normalizeShipmentState(status));
}

function matchesNavBidFilter(bid: MyBid, filter: TransportistaNavFilter): boolean {
  if (filter === 'all') return true;
  const bidStatus = normalizeShipmentState(bid.status);
  const shipmentStatus = normalizeShipmentState(bid.shipment_status);
  if (filter === 'alerta') {
    return shipmentStatus === 'INCIDENTE';
  }
  if (filter === 'puja') return bidStatus === 'OFRECIDA';
  if (bidStatus === 'RECHAZADA') return false;
  const states = NAV_FILTER_STATES[filter];
  return !states || states.includes(shipmentStatus);
}

function getBidUi(bid: MyBid): { className: string; label: string } {
  if (bid.status === 'ACEPTADA') {
    return SHIPMENT_STATUS_UI[bid.shipment_status] || BID_STATUS_UI.ACEPTADA;
  }
  return BID_STATUS_UI[bid.status] || { className: 'ofr', label: bid.status };
}

function statusSnapshot(
  available: VisibleShipment[],
  assigned: VisibleShipment[],
  bids: MyBid[],
): string {
  return JSON.stringify({
    available: available.map(item => `${item.id}:${item.status || ''}`).sort(),
    assigned: assigned.map(item => `${item.id}:${item.status || ''}`).sort(),
    bids: bids.map(bid => `${bid.shipment_id}:${bid.status || ''}:${bid.shipment_status || ''}`).sort(),
  });
}

function buildSummaryCounts(list: VisibleShipment[]) {
  const byState = (state: string) => list.filter(item => item.status === state).length;
  return {
    all: list.length,
    puja: byState('EN_PUJA'),
    transito: byState('EN_TRANSITO') + byState('DEVOLUCION') + byState('DEVOLUCION_EN_TRANSITO'),
    pendiente: byState('ASIGNADA') + byState('ASIGNADA_PREFERENTE') + byState('PENDIENTE_RECOGIDA'),
    entregado: byState('ENTREGADO') + byState('DEVOLUCION_RECIBIDA'),
    alerta: byState('INCIDENTE'),
  };
}

type SortableHeaderProps<Key extends string> = {
  label: string;
  column: Key;
  sort: SortState<Key>;
  inactiveIndicator: string;
  onToggle: (key: Key) => void;
};

function SortableHeader<Key extends string>({
  label,
  column,
  sort,
  inactiveIndicator,
  onToggle,
}: SortableHeaderProps<Key>) {
  const active = sort.key === column;
  const indicator = active ? (sort.dir === 'asc' ? '▲' : '▼') : inactiveIndicator;
  const onKeyDown = (event: ReactKeyboardEvent<HTMLTableCellElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onToggle(column);
  };
  return (
    <th
      className={`sortable${active ? ' is-sorted' : ''}`}
      data-sort={column}
      scope="col"
      role="columnheader"
      tabIndex={0}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onToggle(column)}
      onKeyDown={onKeyDown}
    >
      <span className="sort-label">{label}</span>
      <span className="sort-indicator" aria-hidden="true">{indicator}</span>
    </th>
  );
}

export default function DashBoardTransportistaPage({ embedded = false }: Props) {
  const navigate = useNavigate();

  const [available, setAvailable] = useState<VisibleShipment[]>([]);
  const [myBids, setMyBids] = useState<MyBid[]>([]);
  const [assigned, setAssigned] = useState<VisibleShipment[]>([]);
  const [navStatusFilter, setNavStatusFilter] = useState<TransportistaNavFilter>('all');
  const [statusFilter, setStatusFilter] = useState('EN_PUJA');
  const [recipientFilter, setRecipientFilter] = useState('all');
  const [weightFilter, setWeightFilter] = useState('all');
  const [bidStatusFilter, setBidStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeList, setActiveList] = useState<TransportistaListOrder>('bids');
  const [bidsView, setBidsView] = useState<TransportistaViewMode>(() => readStoredView(MY_BIDS_VIEW_STORAGE_KEY));
  const [availableView, setAvailableView] = useState<TransportistaViewMode>(() => readStoredView(AVAILABLE_VIEW_STORAGE_KEY));
  const [availableSort, setAvailableSort] = useState<SortState<AvailableSortKey>>({ key: 'created', dir: 'desc' });
  const [bidSort, setBidSort] = useState<SortState<BidSortKey>>({ key: 'created', dir: 'desc' });
  const [toast, setToast] = useState<TransportistaToast>({ message: '', type: 'info', visible: false });
  const [activeDelivery, setActiveDelivery] = useState<ActiveDelivery | null>(null);
  const [deliveryQr, setDeliveryQr] = useState<DeliveryQrData | null>(null);
  const [returnDeliveryQr, setReturnDeliveryQr] = useState<{ shipmentId: string; code: string } | null>(null);
  const [deliveryNotCompleted, setDeliveryNotCompleted] = useState(false);
  const [deliveryNotCompletedTitle, setDeliveryNotCompletedTitle] = useState<string | undefined>();
  const [deliveryNotCompletedMessage, setDeliveryNotCompletedMessage] = useState<string | undefined>();
  const [deliverySummary, setDeliverySummary] = useState<DeliverySummaryData | null>(null);
  const [deliverySummaryComment, setDeliverySummaryComment] = useState('');
  const [qrValidating, setQrValidating] = useState(false);

  const mountedRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const statusRefreshInFlightRef = useRef(false);
  const lastStatusSignatureRef = useRef('');
  const navStatusFilterRef = useRef<TransportistaNavFilter>('all');
  const activeDeliveryShipmentIdRef = useRef('');
  const deliverySummaryPersistedRef = useRef(false);
  const bidFormInFlightRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, type: TransportistaToastType = 'info') => {
    if (!mountedRef.current) return;
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    setToast({ message, type, visible: true });
    toastTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setToast(prev => ({ ...prev, visible: false }));
    }, 3000);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
      document.body.classList.remove('delivery-qr-open', 'delivery-summary-open');
    };
  }, []);

  const allShipments = useMemo(() => mergeShipments(available, assigned), [available, assigned]);
  const allShipmentsById = useMemo(
    () => new Map(allShipments.map(item => [item.id, item])),
    [allShipments],
  );
  const bidDescriptions = useMemo(
    () => new Map(allShipments.map(item => [item.id, item.description])),
    [allShipments],
  );
  const statusOptions = useMemo(() => uniqueStatuses(allShipments), [allShipments]);
  const recipientOptions = useMemo(() => uniqueRecipients(available), [available]);

  const loadFromApi = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    let firstFailure: PromiseRejectedResult | undefined;
    try {
      const session = getSession();
      if (!session) return;

      const [availableRes, bidsRes, visibleRes] = await Promise.allSettled([
        dashboardtransportistaService.getAvailable(session),
        dashboardtransportistaService.getMyBids(session),
        dashboardtransportistaService.getVisible(session),
      ]);
      firstFailure = [availableRes, bidsRes, visibleRes].find(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      );

      if (silent && firstFailure) {
        const reason = firstFailure.reason instanceof Error ? firstFailure.reason.message : firstFailure.reason;
        console.warn('No fue posible validar los estados del transportista:', reason);
        return;
      }

      const nextAvailable = availableRes.status === 'fulfilled' && Array.isArray(availableRes.value)
        ? availableRes.value
        : [];
      const nextBids = bidsRes.status === 'fulfilled' && Array.isArray(bidsRes.value)
        ? bidsRes.value
        : [];
      const nextAssigned = visibleRes.status === 'fulfilled' && Array.isArray(visibleRes.value)
        ? visibleRes.value
        : [];

      const nextSignature = statusSnapshot(nextAvailable, nextAssigned, nextBids);
      if (silent && nextSignature === lastStatusSignatureRef.current) return;
      lastStatusSignatureRef.current = nextSignature;

      if (!mountedRef.current) return;

      setAvailable(nextAvailable);
      setMyBids(nextBids);
      setAssigned(nextAssigned);

      const nextAll = mergeShipments(nextAvailable, nextAssigned);
      const states = uniqueStatuses(nextAll);
      setStatusFilter(prev => (prev !== 'all' && !states.includes(prev) ? 'all' : prev));

      const recipients = uniqueRecipients(nextAvailable);
      setRecipientFilter(prev => {
        if (prev === 'all') return prev;
        const selected = recipients.find(name => name.toLowerCase() === prev.toLowerCase());
        return selected || 'all';
      });

      window.dispatchEvent(new CustomEvent('transportista-shipments-summary', {
        detail: buildSummaryCounts(nextAll),
      }));
    } catch (error) {
      console.warn('No fue posible cargar los datos del transportista:', error);
      if (!silent) showToast('No fue posible cargar los envíos', 'error');
    }

    if (firstFailure && !silent && mountedRef.current) {
      const reason = firstFailure.reason instanceof Error ? firstFailure.reason.message : firstFailure.reason;
      console.warn('Carga parcial del dashboard:', reason);
      if (String(reason).includes('401') || /sesi[oó]n|autentic|autoriz|token|expir/i.test(String(reason))) {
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
      await loadFromApi({ silent: true });
    } finally {
      statusRefreshInFlightRef.current = false;
    }
  }, [loadFromApi]);

  const applyNavFilter = useCallback((filter: string) => {
    const next = toNavFilter(filter);
    navStatusFilterRef.current = next;
    setNavStatusFilter(next);
    setStatusFilter('all');
    setBidStatusFilter('all');
  }, []);

  const clearNavFilterFromList = useCallback(() => {
    if (navStatusFilterRef.current === 'all') return;
    navStatusFilterRef.current = 'all';
    setNavStatusFilter('all');
    window.dispatchEvent(new CustomEvent('reset-nav-filter'));
  }, []);

  const toggleAvailableSort = useCallback((key: AvailableSortKey) => {
    setAvailableSort(prev => (
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    ));
  }, []);

  const toggleBidSort = useCallback((key: BidSortKey) => {
    setBidSort(prev => (
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    ));
  }, []);

  const changeBidsView = useCallback((mode: TransportistaViewMode) => {
    setBidsView(mode);
    try {
      sessionStorage.setItem(MY_BIDS_VIEW_STORAGE_KEY, mode);
    } catch {
      // sessionStorage puede estar bloqueado; la vista sigue funcionando en memoria.
    }
  }, []);

  const changeAvailableView = useCallback((mode: TransportistaViewMode) => {
    setAvailableView(mode);
    try {
      sessionStorage.setItem(AVAILABLE_VIEW_STORAGE_KEY, mode);
    } catch {
      // sessionStorage puede estar bloqueado; la vista sigue funcionando en memoria.
    }
  }, []);

  const buildNavigationDetail = useCallback((shipmentId: string): ShipmentNavigationDetail | null => {
    const shipment = allShipmentsById.get(shipmentId);
    const bid = myBids.find(item => String(item.shipment_id) === String(shipmentId));
    if (!shipment && !bid) return null;
    return buildShipmentNavigationDetail(shipmentId, shipment, bid);
  }, [allShipmentsById, myBids]);

  const openTimeline = useCallback((shipmentId: string) => {
    const detail = buildNavigationDetail(shipmentId);
    if (!detail) {
      showToast('No se encontró el envío seleccionado', 'error');
      return;
    }
    openShipmentTimeline(detail);
  }, [buildNavigationDetail, showToast]);

  const openTracking = useCallback((shipmentId: string) => {
    const detail = buildNavigationDetail(shipmentId);
    if (!detail) {
      showToast('No se encontró el envío seleccionado', 'error');
      return;
    }
    openShipmentTracking(detail);
  }, [buildNavigationDetail, showToast]);

  const openBidChat = useCallback((bid: MyBid) => {
    const params = new URLSearchParams({ shipment: String(bid.shipment_id), locked: '1' });
    navigate(`/app/chat?${params.toString()}`);
  }, [navigate]);

  const openBidIncident = useCallback((bid: MyBid) => {
    window.dispatchEvent(new CustomEvent('open-shipment-incident', {
      detail: {
        shipmentId: bid.shipment_id,
        code: bid.shipment_code,
      },
    }));
  }, []);

  const openBidScanner = useCallback((bid: MyBid) => {
    if (bid.service_type === 'LOGISTICA_INVERSA') {
      window.dispatchEvent(new CustomEvent('open-reverse-pickup', {
        detail: {
          shipmentId: bid.shipment_id,
          code: bid.shipment_code,
        },
      }));
      return;
    }
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: {
        shipmentId: bid.shipment_id,
        code: bid.shipment_code,
      },
    }));
  }, []);

  const openReturnScanner = useCallback((bid: MyBid) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: {
        shipmentId: bid.shipment_id,
        code: bid.shipment_code,
        mode: 'return',
      },
    }));
  }, []);

  const openReturnDeliveryQr = useCallback((bid: MyBid) => {
    setReturnDeliveryQr({
      shipmentId: bid.shipment_id,
      code: bid.shipment_code,
    });
  }, []);

  const validateReturnDeliveryQr = useCallback(async () => {
    const active = returnDeliveryQr;
    if (!active) return;
    const session = getSession();
    if (!session) {
      showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }

    try {
      const rows = await dashboardtransportistaService.getVisibleShipment(session, active.shipmentId);
      const current = Array.isArray(rows)
        ? rows.find(row => String(row.id) === String(active.shipmentId))
        : null;
      const status = normalizeShipmentState(current?.status || '');

      setReturnDeliveryQr(null);
      if (status === 'DEVOLUCION_RECIBIDA') {
        showToast('Devolución recibida confirmada.', 'success');
        return;
      }

      setDeliveryNotCompletedTitle('Devolución pendiente');
      setDeliveryNotCompletedMessage(
        'No se ha recibido la devolución por parte del remitente, valide que el remitente lea el QR para recibir la devolución.',
      );
      setDeliveryNotCompleted(true);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'No fue posible validar la recepción de la devolución',
        'error',
      );
    }
  }, [returnDeliveryQr, showToast]);

  const openBidFormForShipment = useCallback(async (item: VisibleShipment) => {
    const shipmentId = item.id;
    const code = item.code;
    if (bidFormInFlightRef.current.has(shipmentId)) return;
    bidFormInFlightRef.current.add(shipmentId);
    try {
      let bids = myBids;
      try {
        const session = getSession();
        if (!session) {
          showToast('Tu sesión ha expirado. Inicia sesión nuevamente.', 'error');
          return;
        }
        const freshBids = await dashboardtransportistaService.getMyBids(session);
        if (Array.isArray(freshBids)) {
          bids = freshBids;
          if (mountedRef.current) setMyBids(freshBids);
        }
      } catch (error) {
        console.warn('No fue posible validar las pujas existentes:', error);
      }

      const previousBid = bids.find(bid => String(bid.shipment_id) === String(shipmentId));
      if (previousBid) {
        showToast(
          `Ya has pujado por el envío ${previousBid.shipment_code || code}. No puedes enviar otra puja.`,
          'error',
        );
        void loadFromApi({ silent: true });
        return;
      }

      const value = Number(item.declared_value);
      window.dispatchEvent(new CustomEvent('open-bid-form', {
        detail: {
          shipmentId,
          code,
          origin: item.origin,
          destination: item.destination,
          weight: String(item.weight_kg),
          description: item.description,
          declaredValue: Number.isFinite(value)
            ? `${item.declared_value_currency || 'COP'} ${value.toLocaleString('es-CO')}`
            : undefined,
          currency: item.declared_value_currency || 'COP',
          distanceKm: item.distancia_km ?? null,
          deliveryAt: item.actual_delivery_at || item.suggested_delivery_at || null,
        },
      }));
    } finally {
      bidFormInFlightRef.current.delete(shipmentId);
    }
  }, [loadFromApi, myBids, showToast]);

  const openDeliveryQr = useCallback((bid: MyBid) => {
    const shipmentId = bid.shipment_id;
    activeDeliveryShipmentIdRef.current = shipmentId;
    const session = getSession();
    if (!session?.user) {
      showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }

    const shipment = allShipmentsById.get(shipmentId);
    if (shipment?.recipient_not_registered) {
      window.dispatchEvent(new CustomEvent('open-third-party-delivery', {
        detail: {
          shipmentId,
          code: bid.shipment_code,
          recipientName: shipment.recipient_name || '',
          recipientEmail: shipment.recipient_email || '',
        },
      }));
      return;
    }

    const deliveredAt = new Date();
    const carrier = {
      id: session.user.id,
      nombre: session.user.name || '',
      correo: session.user.email || '',
    };
    const payload = JSON.stringify({
      tipo: 'EC1_ENTREGA',
      version: 1,
      envio: { id: shipmentId, codigo: bid.shipment_code },
      transportador: carrier,
      receptor: { nombre: shipment?.recipient_name || '' },
      fecha_entrega: deliveredAt.toISOString(),
    });

    setDeliveryQr({
      shipmentId,
      code: bid.shipment_code,
      carrier,
      recipientName: shipment?.recipient_name || '',
      deliveredAt: deliveredAt.toISOString(),
      payload,
    });
  }, [allShipmentsById, showToast]);

  const confirmDeliveryQrDone = useCallback(async () => {
    const activeQr = deliveryQr;
    if (!activeQr) return;
    const shipmentId = activeQr.shipmentId;
    setQrValidating(true);

    let status = '';
    let currentShipment: VisibleShipment | null = null;
    let currentBid = myBids.find(item => String(item.shipment_id) === String(shipmentId));
    status = normalizeShipmentState(currentBid?.shipment_status || '');

    try {
      const session = getSession();
      if (!session) {
        showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
        return;
      }
      const rows = await dashboardtransportistaService.getVisibleShipment(session, shipmentId);
      const current = Array.isArray(rows)
        ? rows.find(row => String(row.id) === String(shipmentId))
        : null;
      currentShipment = current || null;
      status = normalizeShipmentState(current?.status || '');
      if (current) {
        const bidToUpdate = currentBid;
        if (bidToUpdate && mountedRef.current) {
          setMyBids(prev => prev.map(bid => (
            bid.id === bidToUpdate.id ? { ...bid, shipment_status: current.status } : bid
          )));
        }
      }
    } catch {
      status = normalizeShipmentState(currentBid?.shipment_status || '');
    } finally {
      if (mountedRef.current) setQrValidating(false);
    }

    if (status !== 'ENTREGADO') {
      if (mountedRef.current) {
        setDeliveryQr(null);
        setDeliveryNotCompletedTitle('Recepción pendiente');
        setDeliveryNotCompletedMessage(DELIVERY_RECEPTION_PENDING_MESSAGE);
        setDeliveryNotCompleted(true);
      }
      return;
    }

    if (!currentShipment) {
      currentShipment = allShipmentsById.get(shipmentId) || null;
    }
    const pickedUpAt = currentShipment?.picked_up_at || null;
    const deliveredAt = currentShipment?.actual_delivery_at || new Date().toISOString();
    const elapsedSeconds = currentShipment?.pickup_delivery_seconds
      ?? (pickedUpAt
        ? Math.max(0, Math.round((new Date(deliveredAt).getTime() - new Date(pickedUpAt).getTime()) / 1000))
        : null);
    const estimatedSeconds = parseEstimatedDuration(currentBid?.tiempo_entrega);
    const differenceSeconds = estimatedSeconds != null && elapsedSeconds != null
      ? elapsedSeconds - estimatedSeconds
      : null;

    if (!mountedRef.current) return;
    setDeliveryQr(null);
    setDeliveryNotCompleted(false);
    setDeliveryNotCompletedTitle(undefined);
    setDeliveryNotCompletedMessage(undefined);
    setDeliverySummaryComment('');
    deliverySummaryPersistedRef.current = false;
    setDeliverySummary({
      code: currentShipment?.code || currentBid?.shipment_code || '',
      pickedUpAt,
      deliveredAt,
      elapsedSeconds,
      estimatedSeconds,
      differenceSeconds,
    });
  }, [allShipmentsById, deliveryQr, myBids, showToast]);

  const closeDeliverySummary = useCallback(() => {
    if (!deliverySummary) return;
    const shipmentId = activeDeliveryShipmentIdRef.current;
    setDeliverySummary(null);
    if (deliverySummaryPersistedRef.current) return;
    if (!shipmentId) return;
    deliverySummaryPersistedRef.current = true;
    const comment = deliverySummaryComment.trim();

    void (async () => {
      const session = getSession();
      if (!session) {
        deliverySummaryPersistedRef.current = false;
        return;
      }
      try {
        await dashboardtransportistaService.saveDeliveryValidation(session, shipmentId, comment);
        if (mountedRef.current) showToast('Comentario y tiempos de entrega guardados.', 'success');
      } catch {
        deliverySummaryPersistedRef.current = false;
        if (mountedRef.current) showToast('No fue posible guardar el comentario de la entrega.', 'error');
      }
    })();
  }, [deliverySummary, deliverySummaryComment, showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (deliverySummary) {
        closeDeliverySummary();
        return;
      }
      if (deliveryNotCompleted) {
        setDeliveryNotCompleted(false);
        return;
      }
      if (deliveryQr) setDeliveryQr(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deliverySummary, deliveryNotCompleted, deliveryQr, closeDeliverySummary]);

  const closeThirdPartyDelivery = useCallback(() => setActiveDelivery(null), []);
  const handleThirdPartyDelivered = useCallback(() => {
    window.dispatchEvent(new CustomEvent('refresh-available-shipments'));
  }, []);

  useEffect(() => {
    const onOpenThirdPartyDelivery = (event: Event) => {
      const detail = (event as CustomEvent<ThirdPartyDeliveryTarget>).detail;
      if (!detail?.shipmentId) return;
      const session = getSession();
      if (!session) {
        navigate('/login', { replace: true });
        return;
      }
      setActiveDelivery({ ...detail, session });
    };
    window.addEventListener('open-third-party-delivery', onOpenThirdPartyDelivery);
    return () => window.removeEventListener('open-third-party-delivery', onOpenThirdPartyDelivery);
  }, [navigate]);

  useEffect(() => {
    const initialNavFilter = readActiveNavFilter();
    if (initialNavFilter !== 'all') {
      navStatusFilterRef.current = initialNavFilter;
      setNavStatusFilter(initialNavFilter);
      setStatusFilter('all');
      setBidStatusFilter('all');
    }

    const homeSearch = document.getElementById('homeSearch') as HTMLInputElement | null;
    if (homeSearch) setSearchQuery(homeSearch.value || '');

    void loadFromApi();

    const timer = window.setInterval(() => {
      void validateShipmentStatuses();
    }, STATUS_POLL_MS);

    const onVisibilityChange = () => {
      if (!document.hidden) void validateShipmentStatuses();
    };
    const onFocus = () => {
      void validateShipmentStatuses();
    };
    const onRefreshAvailableShipments = () => {
      void loadFromApi();
    };
    const onApplyTransportistaFilter = (event: Event) => {
      const detail = (event as CustomEvent<{ filter?: string }>).detail;
      applyNavFilter(detail?.filter || 'all');
    };
    const onHomeSearchInput = () => {
      setSearchQuery(homeSearch?.value || '');
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('refresh-available-shipments', onRefreshAvailableShipments);
    window.addEventListener('apply-transportista-filter', onApplyTransportistaFilter);
    homeSearch?.addEventListener('input', onHomeSearchInput);
    homeSearch?.addEventListener('search', onHomeSearchInput);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('refresh-available-shipments', onRefreshAvailableShipments);
      window.removeEventListener('apply-transportista-filter', onApplyTransportistaFilter);
      homeSearch?.removeEventListener('input', onHomeSearchInput);
      homeSearch?.removeEventListener('search', onHomeSearchInput);
    };
  }, [applyNavFilter, loadFromApi, validateShipmentStatuses]);

  const availableRows = useMemo(() => {
    const weightMatcher = WEIGHT_FILTERS[weightFilter] || WEIGHT_FILTERS.all;
    const recipientName = (recipientFilter || 'all').toLowerCase();
    const recipientMatcher = (item: VisibleShipment) => {
      if (recipientName === 'all') return true;
      const name = ((item.recipient_name || '').trim() || UNKNOWN_RECIPIENT).toLowerCase();
      return name === recipientName;
    };
    const filtered = allShipments.filter(item => (
      weightMatcher(item)
      && (statusFilter === 'all' || item.status === statusFilter)
      && matchesNavShipmentFilter(item.status, navStatusFilter)
      && recipientMatcher(item)
      && matchesShipmentSearch(item, searchQuery)
    ));
    return sortRows(filtered, availableSort, AVAILABLE_SORT_KEYS[availableSort.key]);
  }, [allShipments, availableSort, navStatusFilter, recipientFilter, searchQuery, statusFilter, weightFilter]);

  const visibleBids = useMemo(() => {
    const isShipmentStatus = SHIPMENT_STATUS_FILTERS.includes(bidStatusFilter);
    const filtered = bidStatusFilter === 'all'
      ? myBids
      : isShipmentStatus
        ? myBids.filter(bid => bid.status === 'ACEPTADA' && bid.shipment_status === bidStatusFilter)
        : myBids.filter(bid => bid.status === bidStatusFilter);
    const visible = filtered
      .filter(bid => matchesNavBidFilter(bid, navStatusFilter))
      .filter(bid => matchesBidSearch(bid, searchQuery));
    return sortRows(visible, bidSort, BID_SORT_KEYS[bidSort.key]);
  }, [bidSort, bidStatusFilter, myBids, navStatusFilter, searchQuery]);

  const availableEmptyMessage = searchQuery.trim()
    ? 'No hay envíos que coincidan con la búsqueda.'
    : 'No hay envíos en este estado.';
  const bidsEmptyMessage = myBids.length === 0
    ? 'Todavía no has realizado ninguna puja.'
    : searchQuery.trim()
      ? 'No hay pujas que coincidan con la búsqueda.'
      : 'No hay pujas en este estado.';

  const describeBid = (bid: MyBid) => bidDescriptions.get(bid.shipment_id) || bid.note || 'Sin descripción';

  const renderAvailableRows = () => {
    if (availableRows.length === 0) {
      return (
        <tr className="packages-empty-row">
          <td colSpan={8}>{availableEmptyMessage}</td>
        </tr>
      );
    }
    return availableRows.map(item => {
      const price = formatDeclaredValue(item);
      return (
        <tr data-id={item.id} key={item.id}>
          <td>
            <TimelineId shipmentId={item.id} code={item.code} onOpen={openTimeline} />
          </td>
          <td>
            <span
              className="package-date"
              title={`${item.sender_name || 'Remitente no registrado'}${item.sender_email ? `\n${item.sender_email}` : ''}`}
            >
              {formatDate(item.created_at)}
            </span>
          </td>
          <td>
            <PackageRoute
              origin={item.origin}
              destination={item.destination}
              description={item.description || 'Sin descripción'}
              shipmentId={item.id}
              code={item.code}
              variant="table"
              onOpenTracking={openTracking}
            />
          </td>
          <td><span className="package-distance">{formatDistance(item.distancia_km)}</span></td>
          <td><span className="package-weight">{item.weight_kg} kg</span></td>
          <td><span className={`price${price.empty ? ' empty' : ''}`}>{price.text}</span></td>
          <td>
            <span className="package-date">
              {formatDate(item.actual_delivery_at || item.suggested_delivery_at)}
            </span>
          </td>
          <td>
            <div className="action-cell">
              {item.status === 'EN_PUJA' ? (
                <button
                  className="package-action-btn primary"
                  type="button"
                  data-action="Pujar"
                  data-id={item.code}
                  onClick={() => void openBidFormForShipment(item)}
                >
                  Pujar
                </button>
              ) : (
                <StatusBadge
                  variant={item.status === 'ENTREGADO' ? 'entregado' : 'ofr'}
                  label={item.status === 'ENTREGADO' ? 'ENTREGADO' : 'ASIGNADO'}
                />
              )}
            </div>
          </td>
        </tr>
      );
    });
  };

  const renderAvailableMobile = () => {
    if (availableRows.length === 0) {
      return <p className="packages-empty-mobile">{availableEmptyMessage}</p>;
    }
    return availableRows.map(item => {
      const price = formatDeclaredValue(item);
      return (
        <div className="package-card-mobile" key={`mobile-${item.id}`}>
          <div className="package-card-header">
            <TimelineId
              shipmentId={item.id}
              code={item.code}
              className="package-card-id"
              onOpen={openTimeline}
            />
          </div>
          <div className="package-card-created">Creado: {formatDate(item.created_at)}</div>
          <div className="package-card-dest">
            <PackageRoute
              origin={item.origin}
              destination={item.destination}
              description={item.description || 'Sin descripción'}
              shipmentId={item.id}
              code={item.code}
              variant="table"
              onOpenTracking={openTracking}
            />
          </div>
          <div className="package-card-dest">
            <span className="package-distance">Distancia: {formatDistance(item.distancia_km)}</span>
          </div>
          <div className="package-card-footer">
            <span className="package-card-date">
              {formatDate(item.actual_delivery_at || item.suggested_delivery_at)}
            </span>
            <span className="package-card-price">{price.text}</span>
            {item.status === 'EN_PUJA' ? (
              <button
                className="package-action-btn primary"
                type="button"
                data-action="Pujar"
                data-id={item.code}
                onClick={() => void openBidFormForShipment(item)}
              >
                Pujar
              </button>
            ) : null}
          </div>
        </div>
      );
    });
  };

  const renderAvailableGrid = () => {
    if (availableRows.length === 0) {
      return <p className="packages-empty-mobile">{availableEmptyMessage}</p>;
    }
    return availableRows.map(item => {
      const price = formatDeclaredValue(item);
      const statusLabel = item.status === 'EN_PUJA'
        ? 'EN PUJA'
        : item.status === 'ENTREGADO' ? 'ENTREGADO' : 'ASIGNADO';
      const statusClass = item.status === 'ENTREGADO' ? 'entregado' : 'ofr';
      return (
        <div
          className={`package-grid-card${item.status === 'INCIDENTE' ? ' row-incident' : ''}`}
          key={`grid-${item.id}`}
        >
          <div className="package-grid-top">
            <TimelineId
              shipmentId={item.id}
              code={item.code}
              className="package-grid-id"
              onOpen={openTimeline}
            />
            <StatusBadge variant={statusClass} label={statusLabel} />
          </div>
          <div className="package-grid-created">Creado: {formatDate(item.created_at)}</div>
          <PackageRoute
            origin={item.origin}
            destination={item.destination}
            description={item.description || 'Sin descripción'}
            shipmentId={item.id}
            code={item.code}
            variant="grid"
            onOpenTracking={openTracking}
          />
          <div className="package-grid-meta">
            <span className="package-grid-date">
              {formatDistance(item.distancia_km)} · {item.weight_kg} kg
            </span>
            <span className="package-grid-price">{price.text}</span>
          </div>
          <div className="package-grid-meta">
            <span className="package-grid-date">
              Entrega: {formatDate(item.actual_delivery_at || item.suggested_delivery_at)}
            </span>
          </div>
          {item.status === 'EN_PUJA' ? (
            <div className="package-grid-actions">
              <button
                className="package-action-btn primary"
                type="button"
                data-action="Pujar"
                data-id={item.code}
                onClick={() => void openBidFormForShipment(item)}
              >
                Pujar
              </button>
            </div>
          ) : null}
        </div>
      );
    });
  };

  const renderBidMeta = (bid: MyBid) => {
    const shipment = allShipmentsById.get(bid.shipment_id);
    const recipientNotRegistered = Boolean(shipment?.recipient_not_registered);
    const deliverLabel = recipientNotRegistered ? 'Entregar a tercero' : 'Entregar';
    const ui = getBidUi(bid);
    const canCollect = bid.status === 'ACEPTADA' && bid.shipment_status === 'PENDIENTE_RECOGIDA';
    const canAcceptReturn = bid.status === 'ACEPTADA' && bid.shipment_status === 'DEVOLUCION';
    const canDeliverReturn = bid.status === 'ACEPTADA' && bid.shipment_status === 'DEVOLUCION_EN_TRANSITO';
    const canDeliver = bid.status === 'ACEPTADA' && bid.shipment_status === 'EN_TRANSITO';
    const canChat = bid.status === 'ACEPTADA';
    const canIncident = bid.status === 'ACEPTADA'
      && ['EN_TRANSITO', 'INCIDENTE', 'NO_ENTREGADO'].includes(bid.shipment_status);
    return {
      shipment,
      recipientNotRegistered,
      deliverLabel,
      ui,
      canCollect,
      canAcceptReturn,
      canDeliverReturn,
      canDeliver,
      canChat,
      canIncident,
    };
  };

  const renderBidsRows = () => {
    if (visibleBids.length === 0) {
      return (
        <tr className="packages-empty-row">
          <td colSpan={10}>{bidsEmptyMessage}</td>
        </tr>
      );
    }
    return visibleBids.map(bid => {
      const meta = renderBidMeta(bid);
      return (
        <tr
          data-id={bid.shipment_id}
          className={bid.shipment_status === 'INCIDENTE' ? 'row-incident' : undefined}
          key={bid.id}
        >
          <td>
            <TimelineId shipmentId={bid.shipment_id} code={bid.shipment_code} onOpen={openTimeline} />
          </td>
          <td>
            <span
              className="package-date"
              title={`${bid.sender_name || 'Remitente no registrado'}${bid.sender_email ? `\n${bid.sender_email}` : ''}`}
            >
              {formatDate(bid.shipment_created_at)}
            </span>
          </td>
          <td>
            <PackageRoute
              origin={bid.origin}
              destination={bid.destination}
              description={describeBid(bid)}
              shipmentId={bid.shipment_id}
              code={bid.shipment_code}
              variant="table"
              onOpenTracking={openTracking}
            />
          </td>
          <td><span className="price">{formatMoney(bid.amount, bid.currency)}</span></td>
          <td><StatusBadge variant={meta.ui.className} label={meta.ui.label} /></td>
          <td><span className="package-date">{formatDate(bid.created_at)}</span></td>
          <td><span className="package-date">{formatDate(bid.shipment_suggested_delivery_at)}</span></td>
          <td>
            <div className="action-cell">
              {meta.canCollect ? (
                <button
                  className="package-action-btn primary collect-btn"
                  type="button"
                  data-shipment-id={bid.shipment_id}
                  data-code={bid.shipment_code}
                  onClick={() => openBidScanner(bid)}
                >
                  Recoger
                </button>
              ) : meta.canAcceptReturn ? (
                <button
                  className="package-action-btn primary return-accept-btn"
                  type="button"
                  data-shipment-id={bid.shipment_id}
                  data-code={bid.shipment_code}
                  onClick={() => openReturnScanner(bid)}
                >
                  Aceptar devolución
                </button>
              ) : '---'}
            </div>
          </td>
          <td>
            <div className="action-cell">
              {meta.canDeliver ? (
                <button
                  className={`mini-btn primary deliver-btn${meta.recipientNotRegistered ? ' third-party-delivery-btn' : ''}`}
                  type="button"
                  data-shipment-id={bid.shipment_id}
                  data-code={bid.shipment_code}
                  onClick={() => openDeliveryQr(bid)}
                >
                  {meta.deliverLabel}
                </button>
              ) : meta.canDeliverReturn ? (
                <button
                  className="mini-btn primary return-delivery-btn"
                  type="button"
                  data-shipment-id={bid.shipment_id}
                  data-code={bid.shipment_code}
                  onClick={() => openReturnDeliveryQr(bid)}
                >
                  Entregar devolución
                </button>
              ) : '---'}
            </div>
          </td>
          <td>
            <div className="action-cell">
              {meta.canChat ? (
                <ShipmentActionIcons
                  shipmentId={bid.shipment_id}
                  code={bid.shipment_code}
                  canIncident={meta.canIncident}
                  onChat={() => openBidChat(bid)}
                  onIncident={() => openBidIncident(bid)}
                />
              ) : '---'}
            </div>
          </td>
        </tr>
      );
    });
  };

  const renderBidsMobile = () => {
    if (visibleBids.length === 0) {
      return <p className="packages-empty-bids">{bidsEmptyMessage}</p>;
    }
    return visibleBids.map(bid => {
      const meta = renderBidMeta(bid);
      return (
        <div
          className={`package-card-mobile${bid.shipment_status === 'INCIDENTE' ? ' row-incident' : ''}`}
          key={`mobile-${bid.id}`}
        >
          <div className="package-card-header">
            <TimelineId
              shipmentId={bid.shipment_id}
              code={bid.shipment_code}
              className="package-card-id"
              onOpen={openTimeline}
            />
            <StatusBadge variant={meta.ui.className} label={meta.ui.label} />
          </div>
          <div className="package-card-created">Creado: {formatDate(bid.shipment_created_at)}</div>
          <div className="package-card-created">
            Entrega deseada: {formatDate(bid.shipment_suggested_delivery_at)}
          </div>
          <div className="package-card-dest">
            <PackageRoute
              origin={bid.origin}
              destination={bid.destination}
              description={describeBid(bid)}
              shipmentId={bid.shipment_id}
              code={bid.shipment_code}
              variant="table"
              onOpenTracking={openTracking}
            />
          </div>
          <div className="package-card-footer">
            <span className="package-card-price">{formatMoney(bid.amount, bid.currency)}</span>
            {meta.canCollect ? (
              <button
                className="package-action-btn primary collect-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openBidScanner(bid)}
              >
                Recoger
              </button>
            ) : null}
            {meta.canAcceptReturn ? (
              <button
                className="package-action-btn primary return-accept-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openReturnScanner(bid)}
              >
                Aceptar devolución
              </button>
            ) : null}
            {meta.canDeliver ? (
              <button
                className={`mini-btn primary deliver-btn${meta.recipientNotRegistered ? ' third-party-delivery-btn' : ''}`}
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openDeliveryQr(bid)}
              >
                {meta.deliverLabel}
              </button>
            ) : null}
            {meta.canDeliverReturn ? (
              <button
                className="mini-btn primary return-delivery-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openReturnDeliveryQr(bid)}
              >
                Entregar devolución
              </button>
            ) : null}
            {meta.canChat ? (
              <ShipmentActionIcons
                shipmentId={bid.shipment_id}
                code={bid.shipment_code}
                canIncident={meta.canIncident}
                onChat={() => openBidChat(bid)}
                onIncident={() => openBidIncident(bid)}
              />
            ) : null}
          </div>
        </div>
      );
    });
  };

  const renderBidsGrid = () => {
    if (visibleBids.length === 0) {
      return <p className="packages-empty-mobile">{bidsEmptyMessage}</p>;
    }
    return visibleBids.map(bid => {
      const meta = renderBidMeta(bid);
      return (
        <div
          className={`package-grid-card${bid.shipment_status === 'INCIDENTE' ? ' row-incident' : ''}`}
          key={`grid-${bid.id}`}
        >
          <div className="package-grid-top">
            <TimelineId
              shipmentId={bid.shipment_id}
              code={bid.shipment_code}
              className="package-grid-id"
              onOpen={openTimeline}
            />
            <StatusBadge variant={meta.ui.className} label={meta.ui.label} />
          </div>
          <div className="package-grid-created">Creado: {formatDate(bid.shipment_created_at)}</div>
          <div className="package-grid-created">
            Entrega deseada: {formatDate(bid.shipment_suggested_delivery_at)}
          </div>
          <PackageRoute
            origin={bid.origin}
            destination={bid.destination}
            description={describeBid(bid)}
            shipmentId={bid.shipment_id}
            code={bid.shipment_code}
            variant="grid"
            onOpenTracking={openTracking}
          />
          <div className="package-grid-meta">
            <span className="package-grid-date">Puja: {formatDate(bid.created_at)}</span>
            <span className="package-grid-price">{formatMoney(bid.amount, bid.currency)}</span>
          </div>
          <div className="package-grid-actions">
            {meta.canCollect ? (
              <button
                className="package-action-btn primary collect-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openBidScanner(bid)}
              >
                Recoger
              </button>
            ) : null}
            {meta.canAcceptReturn ? (
              <button
                className="package-action-btn primary return-accept-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openReturnScanner(bid)}
              >
                Aceptar devolución
              </button>
            ) : null}
            {meta.canDeliver ? (
              <button
                className={`mini-btn primary deliver-btn${meta.recipientNotRegistered ? ' third-party-delivery-btn' : ''}`}
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openDeliveryQr(bid)}
              >
                {meta.deliverLabel}
              </button>
            ) : null}
            {meta.canDeliverReturn ? (
              <button
                className="mini-btn primary return-delivery-btn"
                type="button"
                data-shipment-id={bid.shipment_id}
                data-code={bid.shipment_code}
                onClick={() => openReturnDeliveryQr(bid)}
              >
                Entregar devolución
              </button>
            ) : null}
            {meta.canChat ? (
              <ShipmentActionIcons
                shipmentId={bid.shipment_id}
                code={bid.shipment_code}
                canIncident={meta.canIncident}
                onChat={() => openBidChat(bid)}
                onIncident={() => openBidIncident(bid)}
              />
            ) : null}
          </div>
        </div>
      );
    });
  };

  return (
    <>
      <div className={`legacy-page dashboard-transportista-page${embedded ? ' embedded' : ''}`}>
        <div className="bg-blob blob-1" />
        <div className="bg-blob blob-2" />
        <div className="bg-blob blob-3" />

        <div
          className={`toast ${toast.type}${toast.visible ? ' show' : ''}`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <CheckIcon />
          <span>{toast.message}</span>
        </div>

        <main className="main-container" style={{ width: '100%', maxWidth: '100%', paddingTop: 5 }}>
          <div className="transportista-list-switcher" role="tablist" aria-label="Listas del transportador">
            <button
              className={`transportista-list-tab${activeList === 'bids' ? ' active' : ''}`}
              type="button"
              data-list-order="bids"
              role="tab"
              aria-selected={activeList === 'bids'}
              onClick={() => setActiveList('bids')}
            >
              PUJAS
            </button>
            <button
              className={`transportista-list-tab${activeList === 'shipments' ? ' active' : ''}`}
              type="button"
              data-list-order="shipments"
              role="tab"
              aria-selected={activeList === 'shipments'}
              onClick={() => setActiveList('shipments')}
            >
              ENVÍOS DISPONIBLES
            </button>
          </div>

          <div className="transportista-lists-scroll" id="transportistaListsScroll">
            <section className="packages-section" id="myBidsSection" hidden={activeList !== 'bids'}>
              <div className="glass-card">
                <div className="packages-header">
                  <div className="section-title" style={{ marginBottom: 0 }}>
                    <span className="icon">💰</span>
                    <span>Mis Pujas</span>
                    <DashboardChatbotTools context={DASHBOARD_CHATBOT_CONTEXTS.transportista} />
                  </div>

                  <div className="filter-group">
                    <div className="filter-select-wrap">
                      <label className="filter-select-label" htmlFor="bidStatusFilter">Filtrar por estado</label>
                      <div className="filter-select-box">
                        <select
                          className="filter-select"
                          id="bidStatusFilter"
                          value={bidStatusFilter}
                          onChange={event => {
                            clearNavFilterFromList();
                            setBidStatusFilter(event.target.value);
                          }}
                        >
                          {BID_STATUS_OPTIONS.map(option => (
                            <option value={option.value} key={option.value}>{option.label}</option>
                          ))}
                        </select>
                        <ChevronDownIcon />
                      </div>
                    </div>
                  </div>

                  <div className="view-switch" id="myBidsViewSwitch" role="group" aria-label="Cambiar vista de pujas">
                    <button
                      className={`view-switch-btn${bidsView === 'list' ? ' active' : ''}`}
                      id="myBidsViewListBtn"
                      type="button"
                      aria-pressed={bidsView === 'list'}
                      title="Vista lista"
                      onClick={() => changeBidsView('list')}
                    >
                      <ListViewIcon />
                    </button>
                    <button
                      className={`view-switch-btn${bidsView === 'grid' ? ' active' : ''}`}
                      id="myBidsViewGridBtn"
                      type="button"
                      aria-pressed={bidsView === 'grid'}
                      title="Vista cuadrícula"
                      onClick={() => changeBidsView('grid')}
                    >
                      <GridViewIcon />
                    </button>
                  </div>
                </div>

                <div className="packages-body" id="myBidsBody">
                  <table className="packages-table" hidden={bidsView !== 'list'}>
                    <thead>
                      <tr>
                        <SortableHeader
                          label="Envío"
                          column="code"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Creación"
                          column="created"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Ruta"
                          column="route"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Monto"
                          column="amount"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Estado"
                          column="status"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Fecha puja"
                          column="bidDate"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <SortableHeader
                          label="Entrega deseada"
                          column="desiredDelivery"
                          sort={bidSort}
                          inactiveIndicator=""
                          onToggle={toggleBidSort}
                        />
                        <th scope="col">Recoger</th>
                        <th scope="col">Entregar</th>
                        <th scope="col">Chat</th>
                      </tr>
                    </thead>
                    <tbody id="myBidsTableBody">{renderBidsRows()}</tbody>
                  </table>

                  <div className="packages-mobile" id="myBidsMobile" hidden={bidsView !== 'list'}>
                    {renderBidsMobile()}
                  </div>

                  <div className="packages-grid" id="myBidsGrid" hidden={bidsView !== 'grid'}>
                    {renderBidsGrid()}
                  </div>
                </div>
              </div>
            </section>

            <section className="packages-section" id="availableSection" hidden={activeList !== 'shipments'}>
              <div className="glass-card">
                <div className="packages-header">
                  <div className="section-title" style={{ marginBottom: 0 }}>
                    <span className="icon">📦</span>
                    <span>Envíos Disponibles</span>
                    <DashboardChatbotTools context={DASHBOARD_CHATBOT_CONTEXTS.transportista} />
                  </div>
                  <div className="filter-group" id="transportistaFilterGroup">
                    <div className="filter-select-wrap">
                      <label className="filter-select-label" htmlFor="statusFilterSelect">Filtrar por estado</label>
                      <div className="filter-select-box">
                        <select
                          className="filter-select"
                          id="statusFilterSelect"
                          value={statusFilter}
                          onChange={event => {
                            clearNavFilterFromList();
                            setStatusFilter(event.target.value);
                          }}
                        >
                          <option value="all">Todos los estados</option>
                          {statusOptions.map(state => (
                            <option value={state} key={state}>{STATUS_LABELS[state] || state}</option>
                          ))}
                        </select>
                        <ChevronDownIcon />
                      </div>
                    </div>
                    <div className="filter-select-wrap">
                      <label className="filter-select-label" htmlFor="recipientFilterSelect">Filtrar por destinatario</label>
                      <div className="filter-select-box">
                        <select
                          className="filter-select"
                          id="recipientFilterSelect"
                          value={recipientFilter}
                          onChange={event => setRecipientFilter(event.target.value)}
                        >
                          <option value="all">Todos los destinatarios</option>
                          {recipientOptions.map(name => (
                            <option value={name} key={name}>{name}</option>
                          ))}
                        </select>
                        <ChevronDownIcon />
                      </div>
                    </div>
                    <div className="filter-select-wrap transportista-hidden-filter">
                      <label className="filter-select-label" htmlFor="weightFilterSelect">Filtrar por tamaño</label>
                      <div className="filter-select-box">
                        <select
                          className="filter-select"
                          id="weightFilterSelect"
                          value={weightFilter}
                          onChange={event => setWeightFilter(event.target.value)}
                        >
                          <option value="all">Todos</option>
                          <option value="leve">Livianos (5 kg o menos)</option>
                          <option value="medio">Medianos (5 a 20 kg)</option>
                          <option value="pesado">Pesados (más de 20 kg)</option>
                        </select>
                        <ChevronDownIcon />
                      </div>
                    </div>
                  </div>

                  <div className="view-switch" id="availableViewSwitch" role="group" aria-label="Cambiar vista de envíos disponibles">
                    <button
                      className={`view-switch-btn${availableView === 'list' ? ' active' : ''}`}
                      id="availableViewListBtn"
                      type="button"
                      aria-pressed={availableView === 'list'}
                      title="Vista lista"
                      onClick={() => changeAvailableView('list')}
                    >
                      <ListViewIcon />
                    </button>
                    <button
                      className={`view-switch-btn${availableView === 'grid' ? ' active' : ''}`}
                      id="availableViewGridBtn"
                      type="button"
                      aria-pressed={availableView === 'grid'}
                      title="Vista cuadrícula"
                      onClick={() => changeAvailableView('grid')}
                    >
                      <GridViewIcon />
                    </button>
                  </div>
                </div>

                <div className="packages-body" id="availableBody">
                  <table className="packages-table" hidden={availableView !== 'list'}>
                    <thead>
                      <tr>
                        <SortableHeader
                          label="ID"
                          column="code"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Creación"
                          column="created"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Ruta"
                          column="route"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Distancia"
                          column="distance"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Peso"
                          column="weight"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Valor"
                          column="value"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <SortableHeader
                          label="Fecha de Entrega"
                          column="delivery"
                          sort={availableSort}
                          inactiveIndicator="⇅"
                          onToggle={toggleAvailableSort}
                        />
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody id="availableTableBody">{renderAvailableRows()}</tbody>
                  </table>

                  <div className="packages-mobile" id="availableMobile" hidden={availableView !== 'list'}>
                    {renderAvailableMobile()}
                  </div>

                  <div className="packages-grid" id="availableGrid" hidden={availableView !== 'grid'}>
                    {renderAvailableGrid()}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </main>

        {deliveryQr ? (
          <DeliveryQrModal
            data={deliveryQr}
            validating={qrValidating}
            onClose={() => setDeliveryQr(null)}
            onValidate={() => void confirmDeliveryQrDone()}
          />
        ) : null}

        {returnDeliveryQr ? (
          <ReturnQrModal
            shipment={{ id: returnDeliveryQr.shipmentId, code: returnDeliveryQr.code }}
            variant="carrier"
            onClose={() => setReturnDeliveryQr(null)}
            onValidate={validateReturnDeliveryQr}
          />
        ) : null}

        {deliveryNotCompleted ? (
          <DeliveryNotCompletedModal
            title={deliveryNotCompletedTitle}
            message={deliveryNotCompletedMessage}
            onClose={() => setDeliveryNotCompleted(false)}
          />
        ) : null}

        {deliverySummary ? (
          <DeliverySummaryModal
            data={deliverySummary}
            comment={deliverySummaryComment}
            onCommentChange={setDeliverySummaryComment}
            onClose={closeDeliverySummary}
          />
        ) : null}
      </div>

      {activeDelivery ? (
        <EntregaTercero
          key={activeDelivery.shipmentId}
          shipmentId={activeDelivery.shipmentId}
          code={activeDelivery.code}
          recipientName={activeDelivery.recipientName}
          recipientEmail={activeDelivery.recipientEmail}
          session={activeDelivery.session}
          onClose={closeThirdPartyDelivery}
          onDelivered={handleThirdPartyDelivered}
        />
      ) : null}
    </>
  );
}
