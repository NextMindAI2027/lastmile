import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import NotificacionesPage from '../../notificaciones/pages/NotificacionesPage';
import QREscaneoPage from '../../qrescaneo/pages/QREscaneoPage';
import QRGeneradoPage from '../../qrgenerado/pages/QRGeneradoPage';
import IncidentPage from '../../incident/pages/IncidentPage';
import AutonomousPickupModal from '../../packagePickup/components/AutonomousPickupModal';
import TimeLinePage from '../../timeline/pages/TimeLinePage';
import ActorRatingModal from '../../ratings/components/ActorRatingModal';
import { SENDER_FILTER_STORAGE_KEY } from '../../dashboardremitente/models/dashboardremitente.model';
import QRInvitation from '../../qrinvitation/components/QRInvitation';
import QRInvitationConfirm from '../../qrinvitation/components/QRInvitationConfirm';
import '../../confirmacionexitosa/pages/confirmacion-exitosa.css';
import '../mainnavigation-shell.css';
import ShellStateNav from '../components/ShellStateNav';
import ShellChatSelector from '../components/ShellChatSelector';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import ShellCreationSheet from '../components/ShellCreationSheet';
import ShellPickupModal from '../components/ShellPickupModal';
import MainNavigationToast, { useToast } from '../components/Toast';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import type {
  MainNavigationSection,
  ShellBidsPanelState,
  ShellChatShipment,
  ShellNavMode,
  ShellNavPill,
  ShellPickupModalState,
  ShellShipmentContext,
} from '../models/mainnavigation.model';
import {
  clearSession,
  getAdminMenuOptions,
  getAvailableShipments,
  getChatConversations,
  getMyBids,
  getNotifications,
  getSession,
  getShipmentTimeline,
  getVisibleShipments,
  logout,
  LOGOUT_SUMMARY_KEY,
  SESSION_STARTED_AT_KEY,
  validateOverdueDeliveries,
  type AdminMenuOptions,
  type AuthSession,
  type MyBid,
  type ReceiptActor,
  type ShipmentRatingResult,
  type VisibleShipment,
} from '../../../services/auth';

type ActorRatingRequest = {
  shipmentId: string;
  code: string;
  actor: ReceiptActor;
};

type TimelineRequest = {
  requestId: number;
  detail: ShellShipmentContext;
};

const TAB_PATHS: Record<string, string> = {
  home: '/app/home',
  search: '/app/buscar',
  chat: '/app/chat',
  profile: '/app/configuracion',
  routes: '/app/rutas',
};

const SECTION_TABS: Record<string, MainNavigationSection> = {
  home: 'home',
  buscar: 'search',
  crear: 'create',
  'logistica-inversa': 'home',
  chat: 'chat',
  perfil: 'profile',
  configuracion: 'profile',
  'pujar-flete': 'home',
  pujas: 'home',
  ruta: 'home',
  rutas: 'routes',
  'ruta-recibo': 'home',
  confirmacionexitosa: 'home',
};

const ROLE_UI: Record<string, { icon: string; label: string }> = {
  remitente: { icon: '📦', label: 'Remitente' },
  transportista: { icon: '🚚', label: 'Transportista' },
  receptor: { icon: '📥', label: 'Receptor' },
  administrador: { icon: '🛡️', label: 'Administrador' },
};

const SENDER_HOME_PILLS: ShellNavPill[] = [
  { key: 'all', label: 'Todos', emoji: '🌐' },
  { key: 'puja', label: 'En Puja', emoji: '💰' },
  { key: 'recogida', label: 'Recogida', emoji: '📦' },
  { key: 'transito', label: 'En Tránsito', emoji: '🚚' },
  { key: 'entregado', label: 'Entregados', emoji: '✅' },
  { key: 'alerta', label: 'Alertas', emoji: '⚠️' },
];

const RECEPTOR_HOME_PILLS: ShellNavPill[] = [
  { key: 'todos', label: 'Todos', emoji: '🌐' },
  { key: 'esperados', label: 'Esperados', emoji: '📦' },
  { key: 'transito', label: 'En Tránsito', emoji: '🚚' },
  { key: 'firmar', label: 'Por Firmar', emoji: '✍️' },
  { key: 'recibidos', label: 'Recibidos', emoji: '✅' },
];

const GENERIC_PILLS: ShellNavPill[] = [
  { key: 'all', label: 'Todos', emoji: '🌐' },
  { key: 'transito', label: 'En Tránsito', emoji: '🚚' },
  { key: 'pendiente', label: 'Pendientes', emoji: '⏳' },
  { key: 'puja', label: 'Pujas', emoji: '💰' },
  { key: 'entregado', label: 'Entregados', emoji: '✅' },
  { key: 'alerta', label: 'Alertas', emoji: '⚠️' },
];

const SORT_OPTIONS = [
  { value: 'default', label: 'Por defecto', emoji: '📊' },
  { value: 'title-asc', label: 'Título A → Z', emoji: '🔤' },
  { value: 'title-desc', label: 'Título Z → A', emoji: '🔤' },
  { value: 'progress-desc', label: 'Mayor progreso', emoji: '📈' },
  { value: 'progress-asc', label: 'Menor progreso', emoji: '📉' },
];

const STATUS_CATEGORY: Record<string, ShellChatShipment['category']> = {
  EN_PUJA: 'puja',
  EN_TRANSITO: 'transito',
  DEVOLUCION: 'transito',
  DEVOLUCION_EN_TRANSITO: 'transito',
  DEVOLUCION_RECIBIDA: 'entregado',
  ENTREGADO: 'entregado',
  ASIGNADA: 'pendiente',
  ASIGNADA_PREFERENTE: 'pendiente',
  PENDIENTE_RECOGIDA: 'pendiente',
  INCIDENTE: 'alerta',
  NO_ENTREGADO: 'alerta',
  CANCELADA: 'alerta',
};

const ROLE_CONTENT = {
  remitente: {
    buttonLabel: 'Enviar',
    title: 'Crear nuevo envío',
    subtitle: 'Selecciona el tipo de envío que deseas realizar',
    singleDescription: 'Envía un paquete individual con seguimiento completo',
    multipleDescription: 'Envía múltiples paquetes en un mismo lote (Cuenta Empresarial Premium).',
  },
  transportista: {
    buttonLabel: 'Transportar',
    title: 'Transportar paquetes',
    subtitle: 'Seleccione el tipo de envío que desea Transportar',
    singleDescription: 'Transportar un paquete individual con seguimiento completo',
    multipleDescription: 'Transportar múltiples paquetes en un mismo lote',
  },
  receptor: {
    buttonLabel: 'Recibir',
    title: 'Recibir un envío',
    subtitle: 'Seleccione el tipo de envío que desea recibir',
    singleDescription: 'Recibir un paquete individual con seguimiento completo',
    multipleDescription: 'Recibir múltiples paquetes en un mismo lote',
  },
  administrador: {
    buttonLabel: 'Admin',
    title: 'Crear nuevo envío',
    subtitle: 'Selecciona el tipo de envío que deseas realizar',
    singleDescription: 'Envía un paquete individual con seguimiento completo',
    multipleDescription: 'Envía múltiples paquetes en un mismo lote',
  },
} as const;

const GENERIC_COUNT_KEYS = ['all', 'transito', 'pendiente', 'puja', 'entregado', 'alerta'] as const;

function normalizeStatus(status: string | null | undefined) {
  return String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function categoryForStatus(status: string | null | undefined): ShellChatShipment['category'] {
  return STATUS_CATEGORY[normalizeStatus(status)] ?? 'pendiente';
}

function initialsOf(name: string | null | undefined) {
  return (String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('') || 'SA').toUpperCase();
}

function mapShellShipment(raw: VisibleShipment): ShellChatShipment {
  return {
    id: String(raw.id),
    code: raw.code,
    route: [raw.origin, raw.destination],
    status: String(raw.status || '').replace(/_/g, ' '),
    rawStatus: raw.status,
    category: categoryForStatus(raw.status),
    senderId: String(raw.sender_id || ''),
    recipientId: raw.recipient_id == null ? null : String(raw.recipient_id),
    carrierId: raw.carrier_id == null ? null : String(raw.carrier_id),
    receptor: raw.recipient_name || 'Sin asignar',
    receptorInitials: initialsOf(raw.recipient_name),
    remitente: raw.sender_name || 'Sin asignar',
    remitenteInitials: initialsOf(raw.sender_name),
    transportista: raw.carrier_name || 'Sin asignar',
    transportistaInitials: raw.carrier_name ? initialsOf(raw.carrier_name) : 'SA',
  };
}

function isLinkedToUser(activeSession: AuthSession, shipment: ShellChatShipment) {
  const role = String(activeSession.user.role || '').trim().toLowerCase();
  if (activeSession.user.is_admin || role === 'administrador') return true;
  const userId = String(activeSession.user.id || '');
  if (!userId) return false;
  if (role === 'remitente') return String(shipment.senderId || '') === userId;
  if (role === 'receptor') return String(shipment.recipientId || '') === userId;
  if (role === 'transportista') return String(shipment.carrierId || '') === userId;
  return false;
}

function receiverDetail(shipment: VisibleShipment): ShellShipmentContext {
  return {
    shipmentId: String(shipment.id),
    code: shipment.code,
    origin: shipment.origin,
    destination: shipment.destination,
    transport: shipment.carrier_name || undefined,
    recipientName: shipment.recipient_name,
    status: shipment.status,
    createdAt: shipment.created_at,
    suggestedDeliveryAt: shipment.suggested_delivery_at,
    actualDeliveryAt: shipment.actual_delivery_at,
    pickupDeliverySeconds: shipment.pickup_delivery_seconds,
    deliveryDelaySeconds: shipment.delivery_delay_seconds,
  };
}

function transporterDetail(bid: MyBid): ShellShipmentContext {
  return {
    shipmentId: bid.shipment_id,
    code: bid.shipment_code,
    origin: bid.origin,
    destination: bid.destination,
    status: bid.shipment_status,
    transport: undefined,
    suggestedDeliveryAt: bid.shipment_suggested_delivery_at || null,
  };
}

function isOpen(section: string, expected: string) {
  return section === expected;
}

export default function MainNavigationPage() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { toast, showToast } = useToast();

  const section = pathname.split('/').pop() || 'home';
  const activeTab = SECTION_TABS[section] || 'home';
  const [session] = useState<AuthSession | null>(() => getSession());
  const role = String(session?.user.role || '').trim().toLowerCase();
  const navMode: ShellNavMode = role === 'remitente' && section === 'home'
    ? 'sender-home'
    : role === 'receptor' && section === 'home'
      ? 'receptor-home'
      : 'generic';

  const [visibleCount, setVisibleCount] = useState(0);
  const [sort, setSort] = useState('default');
  const [sortOpen, setSortOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState(() => {
    if (role === 'receptor') return 'todos';
    if (role === 'remitente') {
      try {
        const stored = sessionStorage.getItem(SENDER_FILTER_STORAGE_KEY);
        if (stored && SENDER_HOME_PILLS.some(pill => pill.key === stored)) return stored;
      } catch {
        // sessionStorage puede no estar disponible en algunos navegadores.
      }
    }
    return 'all';
  });
  const [senderCounts, setSenderCounts] = useState<Record<string, number>>({});
  const [receptorCounts, setReceptorCounts] = useState<Record<string, number>>({
    todos: 0,
    esperados: 0,
    transito: 0,
    firmar: 0,
    recibidos: 0,
  });
  const [genericCounts, setGenericCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(GENERIC_COUNT_KEYS.map(key => [key, 0])),
  );
  const [chatUnreadByShipment, setChatUnreadByShipment] = useState<Record<string, number>>({});
  const [shellShipments, setShellShipments] = useState<ShellChatShipment[]>([]);
  const shellShipmentsRef = useRef<ShellChatShipment[]>([]);
  const chatRefreshBusyRef = useRef(false);
  const genericCountsRefreshRef = useRef<Promise<void> | null>(null);
  const timelineRequestRef = useRef(0);
  const pickupRequestRef = useRef(0);

  const [selectedChatId, setSelectedChatId] = useState<string | null>(() => new URLSearchParams(search).get('shipment'));
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsBadge, setNotificationsBadge] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [menuOptions, setMenuOptions] = useState<AdminMenuOptions | null>(null);
  const [pickupState, setPickupState] = useState<ShellPickupModalState | null>(null);
  const [bidsPanel, setBidsPanel] = useState<ShellBidsPanelState | null>(null);
  const [selectedTimeline, setSelectedTimeline] = useState<ShellShipmentContext | null>(null);
  const [actorRating, setActorRating] = useState<ActorRatingRequest | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteConfirmOpen, setInviteConfirmOpen] = useState(false);
  const [inviteGuestName, setInviteGuestName] = useState<string | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const notificationsPopupRef = useRef<HTMLElement>(null);
  const notificationsButtonRef = useRef<HTMLButtonElement>(null);
  const sortWrapperRef = useRef<HTMLDivElement>(null);

  const lockedChat = section === 'chat' && new URLSearchParams(search).get('locked') === '1';
  const chatUnreadTotal = Object.values(chatUnreadByShipment).reduce((total, value) => total + (Number(value) || 0), 0);
  const sortLabel = SORT_OPTIONS.find(option => option.value === sort)?.label ?? 'Por defecto';
  const avatarInitials = session
    ? (String(session.user.name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'US')
    : 'US';
  const avatarRoleIcon = ROLE_UI[role]?.icon ?? '👤';

  const pills = useMemo<ShellNavPill[]>(() => {
    if (navMode === 'sender-home') return SENDER_HOME_PILLS;
    if (navMode === 'receptor-home') return RECEPTOR_HOME_PILLS;
    return GENERIC_PILLS;
  }, [navMode]);

  const activeFilter = pills.some(pill => pill.key === filter) ? filter : pills[0].key;

  const navCounts = useMemo<Record<string, number>>(() => {
    if (navMode === 'sender-home') {
      return {
        all: senderCounts.all ?? 0,
        puja: senderCounts.en_puja ?? 0,
        recogida: senderCounts.recogida ?? 0,
        transito: senderCounts.en_transito ?? 0,
        entregado: senderCounts.entregado ?? 0,
        alerta: senderCounts.alerta ?? 0,
      };
    }
    if (navMode === 'receptor-home') return receptorCounts;
    return genericCounts;
  }, [genericCounts, navMode, receptorCounts, senderCounts]);

  const refreshMenuOptions = useCallback(async () => {
    const activeSession = getSession();
    if (!activeSession) return;
    try {
      const options = await getAdminMenuOptions(activeSession);
      setMenuOptions(options);
    } catch (error) {
      console.warn('No fue posible cargar la configuración del menú:', error);
    }
  }, []);

  useEffect(() => {
    void refreshMenuOptions();
  }, [refreshMenuOptions]);

  const sheetConfig = useMemo(() => {
    const content = ROLE_CONTENT[role as keyof typeof ROLE_CONTENT] ?? ROLE_CONTENT.remitente;
    const usageType = String(session?.user.usage_type || '').trim().toLowerCase();
    const accountType = String(session?.user.account_type || '').trim().toLowerCase();
    const isBusiness = usageType === 'empresarial';
    const isPremium = accountType === 'premium' || (!accountType && session?.user.account_type_id === 2);
    const options = menuOptions ?? {
      single_package: true,
      multi_package: isBusiness || isPremium,
      cargo_single: isBusiness,
      cargo_multiple: isBusiness,
    };
    return {
      ...content,
      showSingle: options.single_package,
      showMultiple: options.multi_package,
      showCargo: options.cargo_single,
      showMultipleCargo: options.cargo_multiple,
      showPackagePickup: role === 'receptor',
    };
  }, [menuOptions, role, session]);

  const refreshChatUnread = useCallback(async () => {
    if (chatRefreshBusyRef.current) return;
    chatRefreshBusyRef.current = true;
    try {
      const activeSession = getSession();
      if (!activeSession) {
        setChatUnreadByShipment({});
        return;
      }
      const conversations = await getChatConversations(activeSession);
      const next: Record<string, number> = {};
      for (const conversation of conversations || []) {
        const shipmentId = String(conversation.shipment_id || '');
        const unread = Number(conversation.unread_count) || 0;
        if (!shipmentId || unread <= 0) continue;
        const shipment = shellShipmentsRef.current.find(item => item.id === shipmentId);
        if (!shipment || !isLinkedToUser(activeSession, shipment)) continue;
        next[shipmentId] = unread;
      }
      setChatUnreadByShipment(next);
    } catch (error) {
      console.warn('No fue posible cargar las conversaciones:', error);
      setChatUnreadByShipment({});
    } finally {
      chatRefreshBusyRef.current = false;
    }
  }, []);

  const refreshNotificationsBadge = useCallback(async () => {
    const activeSession = getSession();
    if (!activeSession) {
      setNotificationsBadge(0);
      return;
    }
    try {
      const feed = await getNotifications(activeSession, 1);
      setNotificationsBadge(feed.unread_count ?? 0);
    } catch {
      setNotificationsBadge(0);
    }
  }, []);

  const loadShellShipments = useCallback(async () => {
    const activeSession = getSession();
    if (!activeSession) {
      shellShipmentsRef.current = [];
      setShellShipments([]);
      return;
    }
    try {
      const rows = await getVisibleShipments(activeSession);
      const mapped = (Array.isArray(rows) ? rows : []).map(mapShellShipment);
      shellShipmentsRef.current = mapped;
      setShellShipments(mapped);
      const currentRole = String(activeSession.user.role || '').trim().toLowerCase();
      if (currentRole !== 'transportista' && currentRole !== 'administrador') {
        setGenericCounts(countForGenericRows(rows));
      }
    } catch (error) {
      console.warn('No fue posible cargar los envíos del shell:', error);
    }
  }, []);

  const refreshGenericNavCounts = useCallback(async () => {
    if (genericCountsRefreshRef.current) return genericCountsRefreshRef.current;
    const activeSession = getSession();
    if (!activeSession) return;
    const currentRole = String(activeSession.user.role || '').trim().toLowerCase();
    if (currentRole !== 'transportista' && currentRole !== 'administrador') return;

    const refresh = (async () => {
      try {
        const requests: Array<Promise<VisibleShipment[]>> = [getVisibleShipments(activeSession)];
        if (currentRole === 'transportista') requests.push(getAvailableShipments(activeSession));
        const results = await Promise.allSettled(requests);
        const rows: VisibleShipment[] = [];
        const seen = new Set<string>();
        let hasResponse = false;
        for (const result of results) {
          if (result.status !== 'fulfilled' || !Array.isArray(result.value)) continue;
          hasResponse = true;
          for (const row of result.value) {
            const id = String(row?.id || '');
            if (!id || seen.has(id)) continue;
            seen.add(id);
            rows.push(row);
          }
        }
        if (!hasResponse) return;
        setGenericCounts(countForGenericRows(rows));
      } catch (error) {
        console.warn('No fue posible actualizar los conteos del menú:', error);
      } finally {
        genericCountsRefreshRef.current = null;
      }
    })();

    genericCountsRefreshRef.current = refresh;
    return refresh;
  }, []);

  const dispatchFeedQuery = useCallback((nextFilter: string, nextSearch: string, nextSort: string) => {
    window.dispatchEvent(new CustomEvent('main-navigation:feed-query', {
      detail: { filter: nextFilter, search: nextSearch, sort: nextSort },
    }));
  }, []);

  const applyFilter = useCallback((nextFilter: string) => {
    setFilter(nextFilter);
    dispatchFeedQuery(nextFilter, searchText, sort);
    if (navMode === 'receptor-home') {
      window.dispatchEvent(new CustomEvent('apply-receptor-filter', { detail: { filter: nextFilter } }));
      return;
    }
    if (role === 'transportista') {
      window.dispatchEvent(new CustomEvent('apply-transportista-filter', { detail: { filter: nextFilter } }));
      return;
    }
    window.dispatchEvent(new CustomEvent('apply-sender-filter', { detail: { filter: nextFilter } }));
  }, [dispatchFeedQuery, navMode, role, searchText, sort]);

  const handleSearchChange = useCallback((value: string) => {
    setSearchText(value);
    dispatchFeedQuery(activeFilter, value, sort);
  }, [activeFilter, dispatchFeedQuery, sort]);

  const handleSortChange = useCallback((value: string) => {
    setSort(value);
    setSortOpen(false);
    dispatchFeedQuery(activeFilter, searchText, value);
  }, [activeFilter, dispatchFeedQuery, searchText]);

  const handleChatSelect = useCallback((shipmentId: string) => {
    const shipment = shellShipmentsRef.current.find(item => item.id === shipmentId);
    setSelectedChatId(shipmentId);
    setChatUnreadByShipment(current => ({ ...current, [shipmentId]: 0 }));
    window.dispatchEvent(new CustomEvent('main-navigation:chat-selection', { detail: { shipmentId } }));
    if (shipment) showToast(`💬 Chat abierto: Paquete ${shipment.code}`, 'info');
  }, [showToast]);

  const closeBidsPanel = useCallback(() => {
    setBidsPanel(null);
    window.dispatchEvent(new CustomEvent('unmount-shipment-bids'));
    window.dispatchEvent(new CustomEvent('unmount-shipment-qr'));
    window.dispatchEvent(new CustomEvent('unmount-shipment-incident'));
    window.dispatchEvent(new CustomEvent('unmount-shipment-scan'));
  }, []);

  const closeTimelinePanel = useCallback(() => {
    timelineRequestRef.current += 1;
    setSelectedTimeline(null);
    window.dispatchEvent(new CustomEvent('unmount-shipment-timeline'));
  }, []);

  const openTimeline = useCallback((detail: ShellShipmentContext) => {
    const requestId = ++timelineRequestRef.current;
    const request: TimelineRequest = { requestId, detail };
    setBidsPanel(null);
    setSelectedTimeline({ ...detail, timelineEvents: [] });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const activeSession = getSession();
    if (!activeSession || !request.detail.shipmentId) return;
    const shipmentId = request.detail.shipmentId;

    void (async () => {
      const [shipmentResult, timelineResult] = await Promise.allSettled([
        getVisibleShipments(activeSession, undefined, undefined, undefined, shipmentId, true),
        getShipmentTimeline(activeSession, shipmentId),
      ]);
      if (requestId !== timelineRequestRef.current) return;
      const next: ShellShipmentContext = { ...request.detail, timelineEvents: [] };
      if (shipmentResult.status === 'fulfilled') {
        const currentShipment = shipmentResult.value.find(row => row.id === shipmentId);
        if (currentShipment) {
          next.code = currentShipment.code;
          next.origin = currentShipment.origin;
          next.destination = currentShipment.destination;
          next.transport = currentShipment.carrier_name || request.detail.transport;
          next.recipientName = currentShipment.recipient_name;
          next.status = currentShipment.status;
          next.createdAt = currentShipment.created_at;
          next.suggestedDeliveryAt = currentShipment.suggested_delivery_at;
          next.actualDeliveryAt = currentShipment.actual_delivery_at;
          next.pickupDeliverySeconds = currentShipment.pickup_delivery_seconds;
          next.deliveryDelaySeconds = currentShipment.delivery_delay_seconds;
          next.canClose = Boolean(activeSession.user.is_admin)
            || activeSession.user.role === 'administrador'
            || currentShipment.sender_id === activeSession.user.id;
        }
      } else {
        console.warn('No fue posible cargar los datos actuales del envío:', shipmentResult.reason);
      }
      if (timelineResult.status === 'fulfilled') {
        next.timelineEvents = timelineResult.value;
      } else {
        console.warn('No fue posible cargar la trazabilidad del envío:', timelineResult.reason);
      }
      setSelectedTimeline(next);
    })();
  }, []);

  const closePickupModal = useCallback(() => {
    pickupRequestRef.current += 1;
    setPickupState(null);
  }, []);

  const openPickupModal = useCallback(async (profile: 'receptor' | 'transportista') => {
    const requestId = ++pickupRequestRef.current;
    setSheetOpen(false);
    setPickupState(profile === 'receptor'
      ? { profile: 'receptor', status: 'loading', shipments: [] }
      : { profile: 'transportista', status: 'loading', bids: [] });
    const activeSession = getSession();
    if (!activeSession) {
      setPickupState(profile === 'receptor'
        ? { profile: 'receptor', status: 'error', shipments: [] }
        : { profile: 'transportista', status: 'error', bids: [] });
      return;
    }
    try {
      if (profile === 'receptor') {
        const rows = await getVisibleShipments(activeSession, 'EN_TRANSITO');
        if (requestId !== pickupRequestRef.current) return;
        const pending = (Array.isArray(rows) ? rows : [])
          .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
        setPickupState({ profile: 'receptor', status: 'ready', shipments: pending });
        return;
      }
      const rows = await getMyBids(activeSession);
      if (requestId !== pickupRequestRef.current) return;
      const pending = (Array.isArray(rows) ? rows : []).filter(row =>
        String(row.status || '').toUpperCase() === 'ACEPTADA'
        && String(row.shipment_status || '').toUpperCase() === 'PENDIENTE_RECOGIDA'
      );
      setPickupState({ profile: 'transportista', status: 'ready', bids: pending });
    } catch (error) {
      console.warn('No fue posible cargar los envíos pendientes por recogida:', error);
      if (requestId !== pickupRequestRef.current) return;
      setPickupState(profile === 'receptor'
        ? { profile: 'receptor', status: 'error', shipments: [] }
        : { profile: 'transportista', status: 'error', bids: [] });
    }
  }, []);

  const handleSingleOption = useCallback(() => {
    if (!sheetConfig.showSingle) {
      showToast('Esta opción no está disponible para tu perfil.', 'info');
      return;
    }
    const activeSession = getSession();
    const currentRole = String(activeSession?.user.role || '').trim().toLowerCase();
    setSheetOpen(false);
    if (currentRole === 'transportista' || currentRole === 'receptor') {
      void openPickupModal(currentRole);
      return;
    }
    if (currentRole === 'remitente') navigate('/app/crear');
  }, [navigate, openPickupModal, sheetConfig.showSingle, showToast]);

  const handleMultipleOption = useCallback(() => {
    if (!sheetConfig.showMultiple) {
      showToast('Esta opción no está disponible para tu perfil.', 'info');
      return;
    }
    setSheetOpen(false);
    const activeSession = getSession();
    const currentRole = String(activeSession?.user.role || '').trim().toLowerCase();
    navigate(currentRole === 'transportista' ? '/app/rutas?view=assigned' : '/app/ruta');
  }, [navigate, sheetConfig.showMultiple, showToast]);

  const handleCargoOption = useCallback(() => {
    if (!sheetConfig.showCargo) {
      showToast('Esta opción no está disponible para tu perfil.', 'info');
      return;
    }
    setSheetOpen(false);
    navigate('/app/carga-un-viaje');
  }, [navigate, sheetConfig.showCargo, showToast]);

  const handleMultipleCargoOption = useCallback(() => {
    if (!sheetConfig.showMultipleCargo) {
      showToast('Esta opción no está disponible para tu perfil.', 'info');
      return;
    }
    setSheetOpen(false);
    navigate('/app/multiplecargo');
  }, [navigate, sheetConfig.showMultipleCargo, showToast]);

  const handlePackagePickupOption = useCallback(() => {
    if (!sheetConfig.showPackagePickup) {
      showToast('Esta opción no está disponible para tu perfil.', 'info');
      return;
    }
    setSheetOpen(false);
    navigate('/app/logistica-inversa');
  }, [navigate, sheetConfig.showPackagePickup, showToast]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    const signedOutAt = new Date().toISOString();
    const signedInAt = sessionStorage.getItem(SESSION_STARTED_AT_KEY) || signedOutAt;
    const activeSession = getSession();
    let shipments: VisibleShipment[] = [];
    if (activeSession) {
      try {
        shipments = await getVisibleShipments(activeSession);
      } catch (error) {
        console.warn('No fue posible calcular el resumen de la sesión:', error);
      }
    }
    const device = navigator.userAgent;
    const browser = /Edg\//.test(device) ? 'Edge' : /Chrome\//.test(device) ? 'Chrome' : /Firefox\//.test(device) ? 'Firefox' : /Safari\//.test(device) ? 'Safari' : 'Navegador';
    const operatingSystem = /Windows/.test(device) ? 'Windows' : /Mac OS X/.test(device) ? 'macOS' : /Android/.test(device) ? 'Android' : /iPhone|iPad/.test(device) ? 'iOS' : /Linux/.test(device) ? 'Linux' : 'Otro';
    sessionStorage.setItem(LOGOUT_SUMMARY_KEY, JSON.stringify({
      user: activeSession?.user,
      signedInAt,
      signedOutAt,
      managedShipments: shipments.length,
      transactions: shipments.length,
      device: `${browser} / ${operatingSystem}`,
    }));
    if (activeSession) await logout(activeSession);
    clearSession();
    navigate('/cierresesion', { replace: true });
  }, [loggingOut, navigate]);

  const closeActorRating = useCallback(() => setActorRating(null), []);

  const handleActorRated = useCallback((result: ShipmentRatingResult) => {
    if (!actorRating) return;
    window.dispatchEvent(new CustomEvent('actor-rating-saved', {
      detail: {
        shipmentId: actorRating.shipmentId,
        code: actorRating.code,
        actor: actorRating.actor,
        result,
      },
    }));
  }, [actorRating]);

  const handleTrackReceiver = useCallback((shipment: VisibleShipment) => {
    closePickupModal();
    window.dispatchEvent(new CustomEvent('open-shipment-tracking', { detail: receiverDetail(shipment) }));
  }, [closePickupModal]);

  const handleTimelineReceiver = useCallback((shipment: VisibleShipment) => {
    closePickupModal();
    window.dispatchEvent(new CustomEvent('open-shipment-timeline', { detail: receiverDetail(shipment) }));
  }, [closePickupModal]);

  const handleScanDelivery = useCallback((shipment: VisibleShipment) => {
    closePickupModal();
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: {
        shipmentId: shipment.id,
        code: shipment.code,
        mode: 'delivery',
        origin: shipment.origin,
        destination: shipment.destination,
        weight: shipment.weight_kg != null ? String(shipment.weight_kg) : undefined,
        recipientName: shipment.recipient_name,
        carrierName: shipment.carrier_name,
      },
    }));
  }, [closePickupModal]);

  const handleTrackTransporter = useCallback((bid: MyBid) => {
    closePickupModal();
    window.dispatchEvent(new CustomEvent('open-shipment-tracking', { detail: transporterDetail(bid) }));
  }, [closePickupModal]);

  const handleScanPickup = useCallback((bid: MyBid) => {
    closePickupModal();
    if (bid.service_type === 'LOGISTICA_INVERSA') {
      window.dispatchEvent(new CustomEvent('open-reverse-pickup', {
        detail: { shipmentId: bid.shipment_id, code: bid.shipment_code },
      }));
      return;
    }
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { shipmentId: bid.shipment_id, code: bid.shipment_code, mode: 'pickup' },
    }));
  }, [closePickupModal]);

  useLayoutEffect(() => {
    document.body.classList.add('main-navigation-page');
    if (!sessionStorage.getItem(SESSION_STARTED_AT_KEY)) {
      sessionStorage.setItem(SESSION_STARTED_AT_KEY, new Date().toISOString());
    }
    return () => {
      document.body.classList.remove('main-navigation-page', 'is-creating', 'is-bids', 'is-timeline', 'is-bids-fullscreen');
    };
  }, []);

  useEffect(() => {
    const welcomeTimer = window.setTimeout(() => showToast('🏠 Bienvenido a Envío Fácil', 'success'), 500);
    return () => window.clearTimeout(welcomeTimer);
  }, [showToast]);

  useLayoutEffect(() => {
    document.body.classList.toggle('is-creating', section === 'crear');
    return () => document.body.classList.remove('is-creating');
  }, [section]);

  useLayoutEffect(() => {
    document.body.classList.toggle('is-bids', Boolean(bidsPanel));
    return () => document.body.classList.remove('is-bids');
  }, [bidsPanel]);

  useLayoutEffect(() => {
    document.body.classList.toggle('is-timeline', Boolean(selectedTimeline));
    return () => document.body.classList.remove('is-timeline');
  }, [selectedTimeline]);

  useEffect(() => {
    const onSenderFilterChanged = (event: Event) => {
      const next = (event as CustomEvent<{ filter?: string }>).detail?.filter;
      if (next && SENDER_HOME_PILLS.some(pill => pill.key === next)) setFilter(next);
    };
    window.addEventListener('sender-filter-changed', onSenderFilterChanged);
    return () => window.removeEventListener('sender-filter-changed', onSenderFilterChanged);
  }, []);

  useEffect(() => {
    if (!pills.some(pill => pill.key === filter)) setFilter(pills[0].key);
  }, [filter, pills]);

  useEffect(() => {
    dispatchFeedQuery(activeFilter, searchText, sort);
  }, [activeFilter, dispatchFeedQuery, pathname, searchText, sort]);

  useEffect(() => {
    setSheetOpen(false);
    const shipmentParam = new URLSearchParams(search).get('shipment');
    if (section === 'chat' && shipmentParam) setSelectedChatId(shipmentParam);
  }, [pathname, search, section]);

  useEffect(() => {
    let cancelled = false;
    const initialize = async () => {
      const activeSession = getSession();
      if (activeSession) {
        try {
          await validateOverdueDeliveries(activeSession);
        } catch (error) {
          console.warn('No fue posible validar entregas estimadas excedidas:', error);
        }
      }
      if (cancelled) return;
      await loadShellShipments();
      if (cancelled) return;
      await refreshChatUnread();
      if (cancelled) return;
      void refreshGenericNavCounts();
      void refreshNotificationsBadge();
    };
    void initialize();

    const chatBadgeTimer = window.setInterval(() => {
      if (!document.hidden) void refreshChatUnread();
    }, 15000);
    const onFocus = () => {
      void refreshChatUnread();
      void refreshGenericNavCounts();
    };
    const onVisibilityChange = () => {
      if (!document.hidden) void refreshChatUnread();
    };
    const onRefreshSender = () => {
      void loadShellShipments().then(() => refreshChatUnread());
    };
    const onRefreshAvailable = () => {
      void loadShellShipments().then(() => refreshChatUnread());
      void refreshGenericNavCounts();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('refresh-sender-shipments', onRefreshSender);
    window.addEventListener('refresh-available-shipments', onRefreshAvailable);

    return () => {
      cancelled = true;
      window.clearInterval(chatBadgeTimer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('refresh-sender-shipments', onRefreshSender);
      window.removeEventListener('refresh-available-shipments', onRefreshAvailable);
    };
  }, [loadShellShipments, refreshChatUnread, refreshGenericNavCounts, refreshNotificationsBadge]);

  useEffect(() => {
    const onSenderSummary = (event: Event) => {
      setSenderCounts((event as CustomEvent<Record<string, number>>).detail || {});
    };
    const onReceptorSummary = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, number>>).detail || {};
      setReceptorCounts(current => ({ ...current, ...detail }));
    };
    const onTransportistaSummary = (event: Event) => {
      setGenericCounts((event as CustomEvent<Record<string, number>>).detail || {});
    };
    const onResetNavFilter = () => {
      const activeSession = getSession();
      if (String(activeSession?.user.role || '').trim().toLowerCase() === 'transportista') {
        setFilter('all');
        dispatchFeedQuery('all', searchText, sort);
      }
    };
    window.addEventListener('sender-shipments-summary', onSenderSummary);
    window.addEventListener('receptor-shipments-summary', onReceptorSummary);
    window.addEventListener('transportista-shipments-summary', onTransportistaSummary);
    window.addEventListener('reset-nav-filter', onResetNavFilter);
    return () => {
      window.removeEventListener('sender-shipments-summary', onSenderSummary);
      window.removeEventListener('receptor-shipments-summary', onReceptorSummary);
      window.removeEventListener('transportista-shipments-summary', onTransportistaSummary);
      window.removeEventListener('reset-nav-filter', onResetNavFilter);
    };
  }, [dispatchFeedQuery, searchText, sort]);

  useEffect(() => {
    const onNotificationsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ unreadCount?: number }>).detail || {};
      setNotificationsBadge(Number(detail.unreadCount) || 0);
    };
    const onFeedCount = (event: Event) => {
      const detail = (event as CustomEvent<{ variant?: string; count?: number }>).detail || {};
      if (detail.variant === 'search') setVisibleCount(Number(detail.count) || 0);
    };
    window.addEventListener('notifications-updated', onNotificationsUpdated);
    window.addEventListener('main-navigation:feed-count', onFeedCount);
    return () => {
      window.removeEventListener('notifications-updated', onNotificationsUpdated);
      window.removeEventListener('main-navigation:feed-count', onFeedCount);
    };
  }, []);

  useEffect(() => {
    const openTimelineHandler = (event: Event) => {
      event.preventDefault();
      openTimeline((event as CustomEvent<ShellShipmentContext>).detail || {});
    };
    const openQr = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail || {};
      setSelectedTimeline(null);
      setBidsPanel({
        kind: 'qr',
        title: `QR de recogida ${detail.code || ''}`.trim(),
        shipment: { ...detail },
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const openIncident = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail || {};
      setSelectedTimeline(null);
      setBidsPanel({
        kind: 'incident',
        title: `Incidente del envío ${detail.code || ''}`.trim(),
        shipment: { ...detail },
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const openScan = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail || {};
      const scanLabel = detail.mode === 'delivery'
        ? 'entrega'
        : detail.mode === 'return'
          ? 'devolución'
          : detail.mode === 'return-delivery'
            ? 'entrega de devolución'
            : 'recogida';
      setSelectedTimeline(null);
      setBidsPanel({
        kind: 'scan',
        title: `Escanear QR de ${scanLabel}${detail.code ? ` #${detail.code}` : ''}`,
        shipment: { ...detail },
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const onReversePickup = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail || {};
      setSelectedTimeline(null);
      setBidsPanel({
        kind: 'reverse-pickup',
        title: `Recogida autónoma${detail.code ? ` #${detail.code}` : ''}`,
        shipment: { ...detail },
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const onCloseBids = () => closeBidsPanel();
    const onUnmountBids = () => setBidsPanel(null);
    const onCloseTimeline = () => closeTimelinePanel();
    const onUnmountTimeline = () => {
      timelineRequestRef.current += 1;
      setSelectedTimeline(null);
    };
    const onTracking = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail;
      if (!detail?.shipmentId) return;
      event.preventDefault();
      const params = new URLSearchParams({ shipmentId: detail.shipmentId });
      if (detail.code) params.set('code', detail.code);
      navigate(`/seguimiento?${params.toString()}`);
    };
    const onBidForm = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail;
      navigate('/app/pujar-flete', { state: { shipment: detail } });
    };
    const onPujaOffers = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail;
      navigate('/app/pujas', { state: { shipment: detail } });
    };
    const onReceipt = (event: Event) => {
      const detail = (event as CustomEvent<ShellShipmentContext>).detail;
      if (!detail?.shipmentId) return;
      event.preventDefault();
      navigate(`/app/confirmacionexitosa?shipmentId=${encodeURIComponent(detail.shipmentId)}`);
    };
    const onActorRating = (event: Event) => {
      const detail = (event as CustomEvent<ActorRatingRequest>).detail;
      if (!detail?.shipmentId || !detail.actor) return;
      event.preventDefault();
      setActorRating(detail);
    };

    window.addEventListener('open-shipment-timeline', openTimelineHandler);
    window.addEventListener('load-shipment-timeline', openTimelineHandler);
    window.addEventListener('open-shipment-qr', openQr);
    window.addEventListener('load-shipment-qr', openQr);
    window.addEventListener('open-shipment-incident', openIncident);
    window.addEventListener('load-shipment-incident', openIncident);
    window.addEventListener('open-scan-panel', openScan);
    window.addEventListener('load-shipment-scan', openScan);
    window.addEventListener('open-reverse-pickup', onReversePickup);
    window.addEventListener('close-shipment-bids', onCloseBids);
    window.addEventListener('unmount-shipment-bids', onUnmountBids);
    window.addEventListener('unmount-shipment-qr', onUnmountBids);
    window.addEventListener('unmount-shipment-incident', onUnmountBids);
    window.addEventListener('unmount-shipment-scan', onUnmountBids);
    window.addEventListener('close-shipment-timeline', onCloseTimeline);
    window.addEventListener('unmount-shipment-timeline', onUnmountTimeline);
    window.addEventListener('open-shipment-tracking', onTracking);
    window.addEventListener('open-bid-form', onBidForm);
    window.addEventListener('open-pujas-view', onPujaOffers);
    window.addEventListener('open-shipment-bids', onPujaOffers);
    window.addEventListener('open-shipment-receipt', onReceipt);
    window.addEventListener('open-actor-rating', onActorRating);

    return () => {
      window.removeEventListener('open-shipment-timeline', openTimelineHandler);
      window.removeEventListener('load-shipment-timeline', openTimelineHandler);
      window.removeEventListener('open-shipment-qr', openQr);
      window.removeEventListener('load-shipment-qr', openQr);
      window.removeEventListener('open-shipment-incident', openIncident);
      window.removeEventListener('load-shipment-incident', openIncident);
      window.removeEventListener('open-scan-panel', openScan);
      window.removeEventListener('load-shipment-scan', openScan);
      window.removeEventListener('open-reverse-pickup', onReversePickup);
      window.removeEventListener('close-shipment-bids', onCloseBids);
      window.removeEventListener('unmount-shipment-bids', onUnmountBids);
      window.removeEventListener('unmount-shipment-qr', onUnmountBids);
      window.removeEventListener('unmount-shipment-incident', onUnmountBids);
      window.removeEventListener('unmount-shipment-scan', onUnmountBids);
      window.removeEventListener('close-shipment-timeline', onCloseTimeline);
      window.removeEventListener('unmount-shipment-timeline', onUnmountTimeline);
      window.removeEventListener('open-shipment-tracking', onTracking);
      window.removeEventListener('open-bid-form', onBidForm);
      window.removeEventListener('open-pujas-view', onPujaOffers);
      window.removeEventListener('open-shipment-bids', onPujaOffers);
      window.removeEventListener('open-shipment-receipt', onReceipt);
      window.removeEventListener('open-actor-rating', onActorRating);
    };
  }, [closeBidsPanel, closeTimelinePanel, navigate, openTimeline]);

  useEffect(() => {
    const activeSession = getSession();
    if (!activeSession) return;
    const shipmentId = new URLSearchParams(search).get('timelineShipment');
    if (!shipmentId) return;
    let cancelled = false;
    const openPendingTimeline = async () => {
      try {
        const [shipments, events] = await Promise.all([
          getVisibleShipments(activeSession, undefined, undefined, undefined, shipmentId),
          getShipmentTimeline(activeSession, shipmentId),
        ]);
        if (cancelled) return;
        const row = shipments.find(item => item.id === shipmentId);
        if (row) {
          setSelectedTimeline({
            shipmentId,
            code: row.code,
            origin: row.origin,
            destination: row.destination,
            transport: row.carrier_name || undefined,
            recipientName: row.recipient_name,
            status: row.status,
            createdAt: row.created_at,
            suggestedDeliveryAt: row.suggested_delivery_at,
            actualDeliveryAt: row.actual_delivery_at,
            pickupDeliverySeconds: row.pickup_delivery_seconds,
            deliveryDelaySeconds: row.delivery_delay_seconds,
            timelineEvents: events,
          });
        }
      } catch (error) {
        console.warn('No fue posible abrir el timeline del envío:', error);
      } finally {
        if (!cancelled) navigate('/app/home', { replace: true });
      }
    };
    void openPendingTimeline();
    return () => {
      cancelled = true;
    };
  }, [navigate, search]);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (sortWrapperRef.current && !sortWrapperRef.current.contains(event.target as Node)) {
        setSortOpen(false);
      }
      if (notificationsOpen
        && notificationsPopupRef.current
        && notificationsButtonRef.current
        && !notificationsPopupRef.current.contains(event.target as Node)
        && !notificationsButtonRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setSortOpen(false);
      if (notificationsOpen) {
        setNotificationsOpen(false);
        notificationsButtonRef.current?.focus();
      }
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notificationsOpen]);

  const openNotifications = () => {
    const next = !notificationsOpen;
    setNotificationsOpen(next);
    if (next) {
      window.dispatchEvent(new CustomEvent('notifications-panel-opened'));
      void refreshNotificationsBadge();
    }
  };

  const handleHomeNavigation = () => {
    if (section !== 'pujar-flete' && section !== 'pujas') {
      window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('close-shipment-timeline', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
    }
    navigate('/app/home');
  };

  const handleBottomNav = (key: string) => {
    if (key === 'create') {
      void refreshMenuOptions();
      setSheetOpen(true);
      return;
    }
    if (key === 'home') {
      handleHomeNavigation();
      return;
    }
    navigate(TAB_PATHS[key] || '/app/home');
  };

  const openProfile = () => {
    window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
    window.dispatchEvent(new CustomEvent('close-shipment-timeline', { bubbles: true }));
    navigate('/app/perfil');
  };

  const timelineForRender = selectedTimeline
    ? {
        ...selectedTimeline,
        code: selectedTimeline.code ?? '',
        origin: selectedTimeline.origin ?? '',
        destination: selectedTimeline.destination ?? '',
      }
    : null;

  return (
    <>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <header className="header" style={{ marginBottom: 0 }}>
        <div className="header-content">
          <div className="brand">
            <BrandLogoWithVersion wrapperClassName="brand-logo corporate-brand" width={32} height={32} />
            <BrandNameWithTooltip className="brand-name">
              <span className="brand-word-envio">Envío</span> <span className="brand-word-facil">Fácil</span>
            </BrandNameWithTooltip>
          </div>

          <div className="header-context">
            <div className={`ctx-home${activeTab === 'home' ? ' active' : ''}`} data-ctx="home">
              <div className="header-search">
                <svg className="header-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  id="homeSearch"
                  placeholder="Buscar envíos por ID, ruta, transportista..."
                  value={searchText}
                  onChange={event => handleSearchChange(event.target.value)}
                />
              </div>
            </div>

            <div className={`ctx-search${activeTab === 'search' ? ' active' : ''}`} data-ctx="search">
              <div className="search-inline">
                <svg className="header-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  id="searchInput"
                  placeholder="Buscar..."
                  value={searchText}
                  onChange={event => handleSearchChange(event.target.value)}
                />
              </div>
              <div className={`sort-dropdown-wrapper${sortOpen ? ' open' : ''}`} id="sortWrapper" ref={sortWrapperRef}>
                <button className="sort-dropdown-btn" id="sortBtn" type="button" onClick={event => { event.stopPropagation(); setSortOpen(current => !current); }}>
                  <span id="sortLabel">{sortLabel}</span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                <div className="sort-dropdown-menu">
                  {SORT_OPTIONS.map(option => (
                    <button
                      className={`sort-option${option.value === sort ? ' active' : ''}`}
                      data-sort={option.value}
                      type="button"
                      key={option.value}
                      onClick={event => { event.stopPropagation(); handleSortChange(option.value); }}
                    >
                      <span className="opt-icon">{option.emoji}</span>
                      <span>{option.label}</span>
                      <svg className="opt-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>
              <div className="results-count"><strong id="visibleCount">{visibleCount}</strong> envíos</div>
            </div>

            <div className={`ctx-chat${activeTab === 'chat' ? ' active' : ''}${lockedChat ? ' is-locked' : ''}`} data-ctx="chat">
              <ShellChatSelector
                shipments={shellShipments}
                unreadByShipment={chatUnreadByShipment}
                selectedId={selectedChatId}
                onSelect={handleChatSelect}
              />
            </div>

            <div className={`ctx-profile${activeTab === 'profile' ? ' active' : ''}`} data-ctx="profile">
              {section !== 'configuracion' && (
                <div className="ctx-profile-title" id="profileContextTitle">Mi Perfil</div>
              )}
            </div>
          </div>

          <div className="header-actions">
            <button
              className="icon-btn"
              id="notificationsButton"
              type="button"
              aria-label="Abrir notificaciones"
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen}
              aria-controls="notificationsPopup"
              ref={notificationsButtonRef}
              onClick={event => { event.stopPropagation(); openNotifications(); }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="badge" id="notificationsBadge" hidden={notificationsBadge === 0}>
                {notificationsBadge > 99 ? '99+' : notificationsBadge}
              </span>
            </button>
            <div
              className="user-avatar"
              id="authenticatedUserAvatar"
              role="button"
              tabIndex={0}
              title="Abrir mi perfil"
              aria-label={session ? `Abrir perfil de ${session.user.name}` : 'Abrir mi perfil'}
              onClick={openProfile}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                openProfile();
              }}
            >
              {avatarInitials}
              <span className="user-avatar-role-icon" aria-hidden="true">{avatarRoleIcon}</span>
            </div>
            <button
              className="main-nav-logout"
              id="mainNavLogout"
              type="button"
              aria-label="Salir de la sesión"
              title="Salir"
              disabled={loggingOut}
              onClick={() => setLogoutConfirmOpen(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <section
        className={`notifications-popup${notificationsOpen ? ' open' : ''}`}
        id="notificationsPopup"
        role="dialog"
        aria-modal="false"
        aria-labelledby="notificationsPopupTitle"
        aria-hidden={!notificationsOpen}
        hidden={!notificationsOpen}
        ref={notificationsPopupRef}
      >
        <header className="notifications-popup-header">
          <h2 className="notifications-popup-title" id="notificationsPopupTitle">Notificaciones</h2>
          <button className="notifications-popup-close" id="closeNotificationsPopup" type="button" aria-label="Cerrar notificaciones" onClick={() => setNotificationsOpen(false)}>
            ×
          </button>
        </header>
        <div className="notifications-popup-content" id="notificationsPopupContent">
          <NotificacionesPage embedded />
        </div>
      </section>

      <ShellStateNav
        visible={isOpen(section, 'home') || isOpen(section, 'buscar')}
        mode={navMode}
        pills={pills}
        counts={navCounts}
        activeFilter={activeFilter}
        onFilter={applyFilter}
        onInvite={() => setInviteConfirmOpen(true)}
        onDropdownOpen={() => { void refreshGenericNavCounts(); }}
      />

      <div id="mainComponentHost" className="views-container">
        <Outlet />
      </div>

      <section className="bids-panel" id="bidsPanel" hidden={!bidsPanel}>
        <header className="bids-panel-header">
          <span id="bidsPanelTitle">{bidsPanel?.title ?? 'Pujas del envío'}</span>
          <button className="bids-panel-close" id="closeBidsPanel" type="button" aria-label="Cerrar panel" onClick={closeBidsPanel}>×</button>
        </header>
        <div className="bids-panel-content" id="bidsPanelContent">
          {bidsPanel?.kind === 'qr' && (
            <QRGeneradoPage
              embedded
              shipment={bidsPanel.shipment}
              onLoadShipment={async (shipmentId): Promise<VisibleShipment | null> => {
                const activeSession = getSession();
                if (!activeSession) throw new Error('Sesión no disponible');
                const rows = await getVisibleShipments(activeSession, undefined, undefined, undefined, shipmentId);
                return (Array.isArray(rows) ? rows : []).find(row => row.id === shipmentId) ?? null;
              }}
            />
          )}
          {bidsPanel?.kind === 'scan' && (
            <QREscaneoPage
              embedded
              mode={bidsPanel.shipment.mode ?? 'pickup'}
              shipment={bidsPanel.shipment}
              onDeliveryScanned={payload => {
                const source = bidsPanel.shipment;
                setBidsPanel(null);
                window.dispatchEvent(new CustomEvent('close-shipment-bids'));
                if ('groupDelivery' in payload) {
                  navigate('/confirmacionrecepcion', {
                    state: {
                      shipmentIds: payload.shipmentIds,
                      routeId: payload.routeId,
                      recipientId: payload.recipientId,
                      code: payload.code,
                      recipientName: payload.recipientName,
                      carrierName: payload.carrierName,
                      deliveredAt: payload.deliveredAt,
                    },
                  });
                  return;
                }
                navigate('/confirmacionrecepcion', {
                  state: {
                    shipmentId: payload.shipmentId,
                    code: payload.code,
                    origin: source.origin,
                    destination: source.destination,
                    weight: source.weight,
                    recipientName: payload.recipientName || source.recipientName,
                    carrierName: payload.carrierName || source.carrierName,
                    deliveredAt: payload.deliveredAt,
                  },
                });
              }}
            />
          )}
          {bidsPanel?.kind === 'reverse-pickup' && bidsPanel.shipment.shipmentId && (
            <AutonomousPickupModal
              shipmentId={bidsPanel.shipment.shipmentId}
              code={bidsPanel.shipment.code}
              onClose={closeBidsPanel}
              onCompleted={() => {
                window.dispatchEvent(new CustomEvent('refresh-available-shipments'));
              }}
            />
          )}
          {bidsPanel?.kind === 'incident' && (
            <IncidentPage embedded shipment={bidsPanel.shipment} />
          )}
        </div>
      </section>

      <section className="timeline-panel" id="timelinePanel" hidden={!selectedTimeline}>
        <header className="timeline-panel-header">
          <span id="timelinePanelTitle">Timeline del envío {selectedTimeline?.code || ''}</span>
          <button className="timeline-panel-close" id="closeTimelinePanel" type="button" aria-label="Volver a los envíos" onClick={closeTimelinePanel}>×</button>
        </header>
        <div className="timeline-panel-content" id="timelinePanelContent">
          {timelineForRender && <TimeLinePage embedded shipment={timelineForRender} />}
        </div>
      </section>

      <ShellCreationSheet
        open={sheetOpen}
        title={sheetConfig.title}
        subtitle={sheetConfig.subtitle}
        singleDescription={sheetConfig.singleDescription}
        multipleDescription={sheetConfig.multipleDescription}
        showSingle={sheetConfig.showSingle}
        showMultiple={sheetConfig.showMultiple}
        showCargo={sheetConfig.showCargo}
        showMultipleCargo={sheetConfig.showMultipleCargo}
        showPackagePickup={sheetConfig.showPackagePickup}
        onClose={() => setSheetOpen(false)}
        onSingle={handleSingleOption}
        onMultiple={handleMultipleOption}
        onCargo={handleCargoOption}
        onMultipleCargo={handleMultipleCargoOption}
        onPackagePickup={handlePackagePickupOption}
      />

      <ShellPickupModal
        state={pickupState}
        onClose={closePickupModal}
        onTrackReceiver={handleTrackReceiver}
        onTimelineReceiver={handleTimelineReceiver}
        onScanDelivery={handleScanDelivery}
        onTrackTransporter={handleTrackTransporter}
        onScanPickup={handleScanPickup}
      />

      <nav id="mainMenu" className="bottom-nav">
        <div className="bottom-nav-inner" id="bottomNav">
          <button
            id="homeOption"
            className={`bottom-nav-item${activeTab === 'home' ? ' active' : ''}`}
            data-view="home"
            type="button"
            onClick={() => handleBottomNav('home')}
          >
            <div className="bottom-nav-icon">🏠</div>
            <span className="bottom-nav-label">Home</span>
          </button>
          <button
            id="routesOption"
            className={`bottom-nav-item${activeTab === 'routes' ? ' active' : ''}`}
            data-view="routes"
            type="button"
            onClick={() => handleBottomNav('routes')}
          >
            <div className="bottom-nav-icon">🗺️</div>
            <span className="bottom-nav-label">Rutas</span>
          </button>
          <button
            id="mainOption"
            className={`bottom-nav-item fab${section === 'crear' ? ' active' : ''}`}
            data-view="create"
            type="button"
            onClick={() => handleBottomNav('create')}
          >
            <div className="bottom-nav-icon">+</div>
            <span className="bottom-nav-label">{sheetConfig.buttonLabel}</span>
          </button>
          <button
            id="chatOption"
            className={`bottom-nav-item${activeTab === 'chat' ? ' active' : ''}`}
            data-view="chat"
            type="button"
            onClick={() => handleBottomNav('chat')}
          >
            <div className="bottom-nav-icon">💬</div>
            <span className="bottom-nav-label">Chat</span>
            <span className="bottom-nav-badge" id="chatUnreadBadge" hidden={chatUnreadTotal === 0}>
              {chatUnreadTotal > 99 ? '99+' : chatUnreadTotal}
            </span>
          </button>
          <button
            id="profileOption"
            className={`bottom-nav-item${activeTab === 'profile' ? ' active' : ''}`}
            data-view="profile"
            type="button"
            onClick={() => handleBottomNav('profile')}
          >
            <div className="bottom-nav-icon">⚙️</div>
            <span className="bottom-nav-label">Configuración</span>
          </button>
        </div>
      </nav>

      <MainNavigationToast toast={toast} id="shellToast" />

      {actorRating && session && (
        <ActorRatingModal
          session={session}
          shipmentId={actorRating.shipmentId}
          code={actorRating.code}
          actor={actorRating.actor}
          onClose={closeActorRating}
          onRated={handleActorRated}
        />
      )}
      {inviteConfirmOpen && (
        <QRInvitationConfirm
          onCancel={() => setInviteConfirmOpen(false)}
          onConfirm={guestName => {
            setInviteConfirmOpen(false);
            setInviteGuestName(guestName ?? null);
            setInviteOpen(true);
          }}
        />
      )}
      {logoutConfirmOpen && (
        <LogoutConfirmModal
          onCancel={() => setLogoutConfirmOpen(false)}
          onConfirm={() => {
            setLogoutConfirmOpen(false);
            void handleLogout();
          }}
        />
      )}
      {inviteOpen && session && (
        <QRInvitation
          session={session}
          invitedName={inviteGuestName}
          onClose={() => {
            setInviteOpen(false);
            setInviteGuestName(null);
          }}
        />
      )}
    </>
  );
}

function countForGenericRows(rows: VisibleShipment[]) {
  const counts: Record<string, number> = Object.fromEntries(GENERIC_COUNT_KEYS.map(key => [key, 0]));
  for (const row of rows) {
    const category = categoryForStatus(row.status);
    if (category === 'alerta') continue;
    counts[category] = (counts[category] ?? 0) + 1;
  }
  counts.alerta = rows.filter(row => normalizeStatus(row.status) === 'INCIDENTE').length;
  return counts;
}
