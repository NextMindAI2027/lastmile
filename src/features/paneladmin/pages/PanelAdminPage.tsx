import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  clearSession,
  getSession,
  logout,
  type AdminChargeShipmentDetail,
  type AdminChargeShipmentSummary,
  type AdminEvent,
  type AdminFinanceDashboard,
  type AdminNode,
  type AdminSummary,
  type AdminSystemAlarm,
  type AdminUser,
  type AdminVersionHistoryItem,
  type AuthSession,
  type VisibleShipment,
} from '../../../services/auth';
import ApoyoIncidentePage from '../../apoyoincidente/pages/ApoyoIncidentePage';
import SupportAdmin from '../../supportadmin/SupportAdmin';
import MetricsPage from '../../metricas/pages/MetricsPage';
import MetricasEstandarPage from '../../metricas/pages/MetricasEstandarPage';
import ShippingRouteListPage from '../../shippingroute/pages/ShippingRouteListPage';
import { APP_VERSION } from '../../../utils/version';
import AdminChatbotView from '../components/AdminChatbotView';
import AdminBlockedCarriersView from '../components/AdminBlockedCarriersView';
import AdminChargesView from '../components/AdminChargesView';
import AdminDashboardView from '../components/AdminDashboardView';
import AdminFinanceDashboardView from '../components/AdminFinanceDashboardView';
import AdminNodesView from '../components/AdminNodesView';
import AdminPackagesView from '../components/AdminPackagesView';
import AdminShipmentChatModal from '../components/AdminShipmentChatModal';
import AdminShipmentTimelineModal from '../components/AdminShipmentTimelineModal';
import AdminUserInfoModal from '../components/AdminUserInfoModal';
import PanelAdminIcon from '../components/PanelAdminIcon';
import PanelAdminSidebar from '../components/PanelAdminSidebar';
import PanelAdminTopbar from '../components/PanelAdminTopbar';
import AdminSettingsView from '../components/AdminSettingsView';
import AdminTransactionsView from '../components/AdminTransactionsView';
import AdminUsersView from '../components/AdminUsersView';
import AdminAlarmsView from '../components/AdminAlarmsView';
import AdminVersionHistoryView from '../components/AdminVersionHistoryView';
import DesignArchitectureView from '../components/design/DesignArchitectureView';
import DesignFlowchartView from '../components/design/DesignFlowchartView';
import DesignSequenceView from '../components/design/DesignSequenceView';
import TestGeoEasy from '../components/TestGeoEasy';
import NextMindLogo from '../../../shared/brand/NextMindLogo';
import type {
  PanelAdminNavTarget,
  PanelAdminParticipant,
  PanelAdminToastState,
  PanelAdminToastType,
  PanelAdminView,
} from '../models/paneladmin.model';
import { paneladminService } from '../services/paneladmin.service';
import {
  dispatchShipmentTracking,
  downloadCsv,
  errorMessage,
  initialsOf,
  roleLabel,
  shipmentTrackingDetail,
  statusLabel,
  VIEW_META,
} from '../utils/paneladmin.helpers';
import './paneladmin.css';

type Props = { embedded?: boolean };

export default function PanelAdminPage({ embedded = false }: Props) {
  const session = useMemo(() => getSession(), []);

  if (!session) return <Navigate to="/login" replace />;
  if (!session.user.is_admin && session.user.role !== 'administrador') {
    return <Navigate to="/app/home" replace />;
  }

  return <PanelAdminContent session={session} embedded={embedded} />;
}

function PanelAdminContent({ session, embedded }: { session: AuthSession; embedded: boolean }) {
  const navigate = useNavigate();
  const mounted = useRef(true);
  const toastTimer = useRef<number | null>(null);
  const summaryRequest = useRef(0);
  const usersRequest = useRef(0);
  const blockedCarriersRequest = useRef(0);
  const packagesRequest = useRef(0);
  const chargesRequest = useRef(0);
  const chargeDetailRequest = useRef(0);
  const financeRequest = useRef(0);
  const eventsRequest = useRef(0);
  const nodesRequest = useRef(0);
  const versionHistoryRequest = useRef(0);
  const alarmsRequest = useRef(0);
  const usersViewActive = useRef(false);
  const chargesViewActive = useRef(false);
  const selectedChargeShipmentRef = useRef<string | null>(null);

  const [view, setView] = useState<PanelAdminView>('dashboard');
  const [days, setDays] = useState(7);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<PanelAdminToastState | null>(null);

  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersQuery, setUsersQuery] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [blockedCarriers, setBlockedCarriers] = useState<AdminUser[]>([]);
  const [blockedCarriersLoading, setBlockedCarriersLoading] = useState(false);
  const [blockedCarriersError, setBlockedCarriersError] = useState<string | null>(null);

  const [packages, setPackages] = useState<VisibleShipment[]>([]);
  const [packageFilter, setPackageFilter] = useState('');
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [chatShipment, setChatShipment] = useState<VisibleShipment | null>(null);
  const [timelineShipment, setTimelineShipment] = useState<VisibleShipment | null>(null);
  const [userInfoParticipant, setUserInfoParticipant] = useState<PanelAdminParticipant | null>(null);

  const [chargeShipments, setChargeShipments] = useState<AdminChargeShipmentSummary[]>([]);
  const [chargeQuery, setChargeQuery] = useState('');
  const [chargesLoading, setChargesLoading] = useState(false);
  const [chargesError, setChargesError] = useState<string | null>(null);
  const [chargeDetail, setChargeDetail] = useState<AdminChargeShipmentDetail | null>(null);
  const [chargeDetailLoading, setChargeDetailLoading] = useState(false);
  const [chargeDetailError, setChargeDetailError] = useState<string | null>(null);
  const [selectedChargeShipmentId, setSelectedChargeShipmentId] = useState<string | null>(null);

  const [financeDashboard, setFinanceDashboard] = useState<AdminFinanceDashboard | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [financeError, setFinanceError] = useState<string | null>(null);

  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [nodes, setNodes] = useState<AdminNode[]>([]);
  const [nodesLoading, setNodesLoading] = useState(false);
  const [nodesError, setNodesError] = useState<string | null>(null);

  const [versionHistory, setVersionHistory] = useState<AdminVersionHistoryItem[]>([]);
  const [versionHistoryLoading, setVersionHistoryLoading] = useState(false);
  const [versionHistoryError, setVersionHistoryError] = useState<string | null>(null);

  const [alarms, setAlarms] = useState<AdminSystemAlarm[]>([]);
  const [alarmsLoading, setAlarmsLoading] = useState(false);
  const [alarmsError, setAlarmsError] = useState<string | null>(null);

  const userName = String(session.user.name || 'Administrador');

  const showToast = useCallback((message: string, type: PanelAdminToastType = 'info') => {
    setToast({ message, type });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 3000);
  }, []);

  const loadSummary = useCallback(async (range = days) => {
    const requestId = ++summaryRequest.current;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await paneladminService.getSummary(session, range);
      if (!mounted.current || requestId !== summaryRequest.current) return;
      setSummary(data);
    } catch (error) {
      if (!mounted.current || requestId !== summaryRequest.current) return;
      const message = errorMessage(error, 'No fue posible cargar las métricas');
      setSummaryError(message);
      showToast(`⚠️ ${message}`, 'error');
    } finally {
      if (mounted.current && requestId === summaryRequest.current) setSummaryLoading(false);
    }
  }, [days, session, showToast]);

  const loadUsers = useCallback(async (query: string) => {
    const requestId = ++usersRequest.current;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const data = await paneladminService.getUsers(session, query);
      if (!mounted.current || requestId !== usersRequest.current) return;
      setUsers(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== usersRequest.current) return;
      setUsers([]);
      setUsersError(errorMessage(error, 'No fue posible cargar los usuarios'));
    } finally {
      if (mounted.current && requestId === usersRequest.current) setUsersLoading(false);
    }
  }, [session]);

  const loadBlockedCarriers = useCallback(async () => {
    const requestId = ++blockedCarriersRequest.current;
    setBlockedCarriersLoading(true);
    setBlockedCarriersError(null);
    try {
      const data = await paneladminService.getBlockedCarriers(session);
      if (!mounted.current || requestId !== blockedCarriersRequest.current) return;
      setBlockedCarriers(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== blockedCarriersRequest.current) return;
      setBlockedCarriers([]);
      setBlockedCarriersError(
        errorMessage(error, 'No fue posible cargar los transportadores bloqueados'),
      );
    } finally {
      if (mounted.current && requestId === blockedCarriersRequest.current) {
        setBlockedCarriersLoading(false);
      }
    }
  }, [session]);

  const loadPackages = useCallback(async () => {
    const requestId = ++packagesRequest.current;
    setPackagesLoading(true);
    setPackagesError(null);
    try {
      const data = await paneladminService.getPackages(session);
      if (!mounted.current || requestId !== packagesRequest.current) return;
      setPackages(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== packagesRequest.current) return;
      setPackages([]);
      setPackagesError(errorMessage(error, 'No fue posible cargar los paquetes'));
    } finally {
      if (mounted.current && requestId === packagesRequest.current) setPackagesLoading(false);
    }
  }, [session]);

  const loadChargeDetail = useCallback(async (shipmentId: string) => {
    const requestId = ++chargeDetailRequest.current;
    selectedChargeShipmentRef.current = shipmentId;
    setSelectedChargeShipmentId(shipmentId);
    setChargeDetailLoading(true);
    setChargeDetailError(null);
    try {
      const data = await paneladminService.getChargeShipmentDetail(session, shipmentId);
      if (!mounted.current || requestId !== chargeDetailRequest.current) return;
      setChargeDetail(data);
    } catch (error) {
      if (!mounted.current || requestId !== chargeDetailRequest.current) return;
      setChargeDetail(null);
      setChargeDetailError(errorMessage(error, 'No fue posible cargar el detalle de cobros'));
    } finally {
      if (mounted.current && requestId === chargeDetailRequest.current) {
        setChargeDetailLoading(false);
      }
    }
  }, [session]);

  const collapseChargeDetail = useCallback(() => {
    chargeDetailRequest.current += 1;
    selectedChargeShipmentRef.current = null;
    setSelectedChargeShipmentId(null);
    setChargeDetail(null);
    setChargeDetailLoading(false);
    setChargeDetailError(null);
  }, []);

  const loadChargeShipments = useCallback(async (query = chargeQuery) => {
    const requestId = ++chargesRequest.current;
    setChargesLoading(true);
    setChargesError(null);
    try {
      const data = await paneladminService.getChargeShipments(session, query);
      if (!mounted.current || requestId !== chargesRequest.current) return;
      const rows = Array.isArray(data) ? data : [];
      setChargeShipments(rows);
      if (!rows.length) {
        selectedChargeShipmentRef.current = null;
        setSelectedChargeShipmentId(null);
        setChargeDetail(null);
        setChargeDetailError(null);
        return;
      }
      const selected = selectedChargeShipmentRef.current;
      if (selected && !rows.some(row => row.shipment_id === selected)) {
        selectedChargeShipmentRef.current = null;
        setSelectedChargeShipmentId(null);
        setChargeDetail(null);
        setChargeDetailError(null);
      }
    } catch (error) {
      if (!mounted.current || requestId !== chargesRequest.current) return;
      setChargeShipments([]);
      selectedChargeShipmentRef.current = null;
      setSelectedChargeShipmentId(null);
      setChargeDetail(null);
      setChargesError(errorMessage(error, 'No fue posible cargar los cobros'));
    } finally {
      if (mounted.current && requestId === chargesRequest.current) setChargesLoading(false);
    }
  }, [chargeQuery, loadChargeDetail, session]);

  const loadFinanceDashboard = useCallback(async () => {
    const requestId = ++financeRequest.current;
    setFinanceLoading(true);
    setFinanceError(null);
    try {
      const data = await paneladminService.getFinanceDashboard(session);
      if (!mounted.current || requestId !== financeRequest.current) return;
      setFinanceDashboard(data);
    } catch (error) {
      if (!mounted.current || requestId !== financeRequest.current) return;
      setFinanceError(errorMessage(error, 'No fue posible cargar el dashboard financiero'));
    } finally {
      if (mounted.current && requestId === financeRequest.current) setFinanceLoading(false);
    }
  }, [session]);

  const loadEvents = useCallback(async () => {
    const requestId = ++eventsRequest.current;
    setEventsLoading(true);
    setEventsError(null);
    try {
      const data = await paneladminService.getEvents(session);
      if (!mounted.current || requestId !== eventsRequest.current) return;
      setEvents(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== eventsRequest.current) return;
      setEvents([]);
      setEventsError(errorMessage(error, 'No fue posible cargar las transacciones'));
    } finally {
      if (mounted.current && requestId === eventsRequest.current) setEventsLoading(false);
    }
  }, [session]);

  const loadVersionHistory = useCallback(async () => {
    const requestId = ++versionHistoryRequest.current;
    setVersionHistoryLoading(true);
    setVersionHistoryError(null);
    try {
      const data = await paneladminService.getVersionHistory(session);
      if (!mounted.current || requestId !== versionHistoryRequest.current) return;
      setVersionHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== versionHistoryRequest.current) return;
      setVersionHistory([]);
      setVersionHistoryError(errorMessage(error, 'No fue posible cargar el historial de versiones'));
    } finally {
      if (mounted.current && requestId === versionHistoryRequest.current) {
        setVersionHistoryLoading(false);
      }
    }
  }, [session]);

  const loadAlarms = useCallback(async () => {
    const requestId = ++alarmsRequest.current;
    setAlarmsLoading(true);
    setAlarmsError(null);
    try {
      const data = await paneladminService.getSystemAlarms(session);
      if (!mounted.current || requestId !== alarmsRequest.current) return;
      setAlarms(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== alarmsRequest.current) return;
      setAlarms([]);
      setAlarmsError(errorMessage(error, 'No fue posible cargar las alarmas del sistema'));
    } finally {
      if (mounted.current && requestId === alarmsRequest.current) {
        setAlarmsLoading(false);
      }
    }
  }, [session]);

  const loadNodes = useCallback(async (silent = false) => {
    const requestId = ++nodesRequest.current;
    setNodesLoading(true);
    setNodesError(null);
    try {
      const data = await paneladminService.getNodes(session);
      if (!mounted.current || requestId !== nodesRequest.current) return;
      setNodes(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!mounted.current || requestId !== nodesRequest.current) return;
      const message = errorMessage(error, 'No fue posible cargar los nodos');
      setNodesError(message);
      if (!silent) showToast(`⚠️ ${message}`, 'error');
    } finally {
      if (mounted.current && requestId === nodesRequest.current) setNodesLoading(false);
    }
  }, [session, showToast]);

  useEffect(() => {
    if (embedded) return;
    document.body.classList.add('panel-admin-standalone-page');
    return () => {
      document.body.classList.remove('panel-admin-standalone-page');
    };
  }, [embedded]);

  useEffect(() => {
    mounted.current = true;
    void Promise.all([loadSummary(), loadNodes(true)]);

    const welcomeTimer = window.setTimeout(() => {
      if (mounted.current) showToast('👋 Bienvenido al Panel de Administración', 'success');
    }, 600);

    return () => {
      mounted.current = false;
      window.clearTimeout(welcomeTimer);
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
    // Solo se ejecuta al montar la pantalla; las recargas las disparan las acciones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const active = view === 'users';
    const wasActive = usersViewActive.current;
    usersViewActive.current = active;
    if (!active || !wasActive) return;
    const timer = window.setTimeout(() => {
      void loadUsers(usersQuery);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [loadUsers, usersQuery, view]);

  useEffect(() => {
    const active = view === 'charges';
    const wasActive = chargesViewActive.current;
    chargesViewActive.current = active;
    if (!active || !wasActive) return;
    const timer = window.setTimeout(() => {
      void loadChargeShipments(chargeQuery);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [chargeQuery, loadChargeShipments, view]);

  const switchView = useCallback((target: PanelAdminNavTarget) => {
    if (target === 'rate-management') {
      navigate('/ratemanagement');
      return;
    }
    if (target === 'config') {
      setView('settings');
      if (window.innerWidth < 1024) setSidebarOpen(false);
      return;
    }

    setView(target);
    if (window.innerWidth < 1024) setSidebarOpen(false);
    else if (target === 'charges') setSidebarHidden(true);

    if (target === 'dashboard') void loadSummary();
    else if (target === 'users') void loadUsers(usersQuery);
    else if (target === 'blocked-carriers') void loadBlockedCarriers();
    else if (target === 'packages') void loadPackages();
    else if (target === 'charges') void loadChargeShipments(chargeQuery);
    else if (target === 'finance') void loadFinanceDashboard();
    else if (target === 'transactions') void loadEvents();
    else if (target === 'nodes') void loadNodes(false);
    else if (target === 'version-history') void loadVersionHistory();
    else if (target === 'alarms') void loadAlarms();
  }, [
    chargeQuery,
    loadAlarms,
    loadBlockedCarriers,
    loadChargeShipments,
    loadEvents,
    loadFinanceDashboard,
    loadNodes,
    loadPackages,
    loadSummary,
    loadUsers,
    loadVersionHistory,
    navigate,
    usersQuery,
  ]);

  const changeDays = (nextDays: number) => {
    setDays(nextDays);
    void loadSummary(nextDays);
  };

  const refreshDashboard = async () => {
    setRefreshing(true);
    if (view === 'alarms') {
      showToast('Actualizando alarmas del sistema...', 'info');
      try {
        await loadAlarms();
      } finally {
        if (mounted.current) {
          setRefreshing(false);
          showToast('✅ Alarmas del sistema actualizadas', 'success');
        }
      }
      return;
    }
    if (view === 'version-history') {
      showToast('Actualizando historial de versiones...', 'info');
      try {
        await loadVersionHistory();
      } finally {
        if (mounted.current) {
          setRefreshing(false);
          showToast('✅ Historial de versiones actualizado', 'success');
        }
      }
      return;
    }
    if (view === 'finance') {
      showToast('Actualizando liquidación y recaudo...', 'info');
      try {
        await loadFinanceDashboard();
      } finally {
        if (mounted.current) {
          setRefreshing(false);
          showToast('✅ Dashboard financiero actualizado', 'success');
        }
      }
      return;
    }
    if (view === 'charges') {
      showToast('Actualizando cobros...', 'info');
      try {
        await loadChargeShipments(chargeQuery);
        const selectedId = selectedChargeShipmentRef.current;
        if (selectedId) await loadChargeDetail(selectedId);
      } finally {
        if (mounted.current) {
          setRefreshing(false);
          showToast('✅ Cobros actualizados', 'success');
        }
      }
      return;
    }
    showToast('Actualizando métricas...', 'info');
    try {
      await Promise.all([loadSummary(), loadNodes(true)]);
    } finally {
      if (mounted.current) {
        setRefreshing(false);
        showToast('✅ Métricas actualizadas', 'success');
      }
    }
  };

  const handleMetricClick = (metric: string) => {
    if (metric === 'packages') switchView('packages');
    else if (metric === 'routes') switchView('routes');
    else if (metric === 'transactions') switchView('transactions');
    else if (metric === 'block') switchView('nodes');
    else if (metric === 'incidents') switchView('metrics');
  };

  const handleToggleSidebar = () => {
    if (window.innerWidth >= 1024) {
      setSidebarHidden(hidden => !hidden);
      return;
    }
    setSidebarOpen(open => !open);
  };

  const handleNotifications = () => {
    if (summary?.recent_events?.length) switchView('transactions');
    else showToast('Sin eventos recientes', 'info');
  };

  const handleProfile = () => {
    showToast(`Perfil: ${userName} — Administrador`, 'info');
  };

  const handleLogout = async () => {
    if (!window.confirm('¿Deseas cerrar sesión de administrador?')) return;
    const session = getSession();
    if (session) await logout(session);
    clearSession();
    navigate('/login');
  };

  const exportCurrentView = () => {
    const stamp = new Date().toISOString().slice(0, 10);

    if (view === 'users') {
      downloadCsv(`admin-usuarios-${stamp}.csv`, [
        ['Nombre', 'Email', 'Rol', 'Empresa', 'Ciudad', 'Calificación', 'Reseñas', 'Estado', 'Registro'],
        ...users.map(user => [
          user.name,
          user.email,
          roleLabel(user.role),
          user.company || '',
          user.city || '',
          user.rating_avg ?? '',
          user.rating_count ?? 0,
          user.is_active ? 'Activo' : 'Inactivo',
          user.created_at || '',
        ]),
      ]);
    } else if (view === 'blocked-carriers') {
      downloadCsv(`admin-transportadores-bloqueados-${stamp}.csv`, [
        ['Nombre', 'Email', 'Empresa', 'Ciudad', 'Motivo', 'Fecha de bloqueo'],
        ...blockedCarriers.map(carrier => [
          carrier.name,
          carrier.email,
          carrier.company || '',
          carrier.city || '',
          carrier.bids_blocked_reason || '',
          carrier.bids_blocked_at || '',
        ]),
      ]);
    } else if (view === 'packages') {
      const filtered = packageFilter
        ? packages.filter(shipment => shipment.status === packageFilter)
        : packages;
      downloadCsv(`admin-paquetes-${stamp}.csv`, [
        ['Código', 'Estado', 'Origen', 'Destino', 'Remitente', 'Receptor', 'Transportista', 'Valor', 'Moneda', 'Creado'],
        ...filtered.map(shipment => [
          shipment.code,
          statusLabel(shipment.status),
          shipment.origin,
          shipment.destination,
          shipment.sender_name || '',
          shipment.recipient_name || '',
          shipment.carrier_name || '',
          shipment.accepted_value ?? shipment.declared_value ?? '',
          shipment.declared_value_currency || 'COP',
          shipment.created_at || '',
        ]),
      ]);
    } else if (view === 'charges') {
      downloadCsv(`admin-cobros-${stamp}.csv`, [
        ['Código', 'Estado', 'Origen', 'Destino', 'Remitente', 'Transportador', 'Receptor', 'Cobros', 'Total liquidado', 'Moneda', 'Última liquidación'],
        ...chargeShipments.map(shipment => [
          shipment.code,
          statusLabel(shipment.status),
          shipment.origin,
          shipment.destination,
          shipment.sender_name || '',
          shipment.carrier_name || '',
          shipment.recipient_name || '',
          shipment.settlement_count,
          shipment.total_charged,
          shipment.currency,
          shipment.last_settled_at || '',
        ]),
      ]);
    } else if (view === 'finance' && financeDashboard) {
      downloadCsv(`admin-liquidacion-recaudo-${stamp}.csv`, [
        ['Indicador', 'Valor'],
        ['Total liquidado', financeDashboard.billed_total],
        ['Total recaudado', financeDashboard.collected_total],
        ['Cartera pendiente', financeDashboard.outstanding_total],
        ['Nivel de cartera (%)', financeDashboard.portfolio_level],
        ['Nivel de recaudo (%)', financeDashboard.collection_rate],
        ['Cartera vencida (+30 días)', financeDashboard.overdue_total],
        ['Comisiones de flete', financeDashboard.freight_total],
        ['Tarifas y servicios VAS', financeDashboard.vas_total],
        [],
        ['Cuenta', 'Usuario', 'Rol', 'Correo', 'Estado', 'Liquidado', 'Recaudado', 'Cartera pendiente', 'Nivel recaudo (%)', 'Última liquidación', 'Último recaudo'],
        ...financeDashboard.accounts.map(account => [
          account.account_id,
          account.user_name,
          roleLabel(account.user_role),
          account.user_email || '',
          account.account_status === 'active'
            ? 'Activa'
            : account.account_status === 'suspended'
              ? 'Suspendida'
              : account.account_status === 'closed'
                ? 'Cerrada'
                : account.account_status,
          account.billed_total,
          account.collected_total,
          account.outstanding_total,
          account.collection_rate,
          account.last_settlement_at || '',
          account.last_collection_at || '',
        ]),
      ]);
    } else if (view === 'transactions') {
      downloadCsv(`admin-transacciones-${stamp}.csv`, [
        ['Fecha', 'Evento', 'Agregado', 'ID agregado', 'Actor', 'Rol actor', 'Versión'],
        ...events.map(event => [
          event.occurred_at || '',
          event.event_type,
          event.aggregate_type,
          event.aggregate_id,
          event.actor_name || event.actor_id || '',
          event.actor_role ? roleLabel(event.actor_role) : '',
          event.version,
        ]),
      ]);
    } else if (view === 'alarms') {
      downloadCsv(`admin-alarmas-${stamp}.csv`, [
        ['Fecha', 'Prioridad', 'Tipo', 'Título', 'Descripción', 'Envío', 'Detalles'],
        ...alarms.map(item => [
          item.created_at || '',
          item.priority,
          item.alarm_type,
          item.title,
          item.description,
          item.shipment_code || item.shipment_id || '',
          JSON.stringify(item.details || {}),
        ]),
      ]);
    } else if (view === 'version-history') {
      downloadCsv(`admin-historial-versiones-${stamp}.csv`, [
        ['Versión', 'Versión semántica', 'Compilación', 'Tipo', 'Título', 'Cambios', 'Registrado'],
        ...versionHistory.map(item => [
          item.version,
          item.semantic_version,
          item.build_date,
          item.change_type,
          item.title,
          (item.changes || []).join(' | '),
          item.created_at || '',
        ]),
      ]);
    } else if (view === 'nodes') {
      downloadCsv(`admin-nodos-${stamp}.csv`, [
        ['Nombre', 'Email', 'Rol', 'Estado', 'ID de nodo', 'Registro'],
        ...nodes.map(node => [
          node.name,
          node.email,
          roleLabel(node.role),
          node.is_active ? 'Activo' : 'Inactivo',
          node.bc_node_id || '',
          node.created_at || '',
        ]),
      ]);
    } else if (summary) {
      const totals = summary.totals || {};
      downloadCsv(`admin-dashboard-${days}d-${stamp}.csv`, [
        ['Métrica', 'Valor'],
        ['Paquetes', totals.packages ?? 0],
        ['Rutas', totals.routes ?? 0],
        ['Usuarios', totals.users ?? 0],
        ['Nodos', totals.nodes ?? 0],
        ['Nodos activos', totals.active_nodes ?? 0],
        ['Transacciones', totals.transactions ?? 0],
        [`Transacciones últimos ${days} días`, totals.transactions_period ?? 0],
        ['Eventos hoy', totals.events_today ?? 0],
        ['Entregados', totals.delivered ?? 0],
        ['En tránsito', totals.in_transit ?? 0],
        ['Pendientes', totals.pending ?? 0],
        ['Cancelados', totals.cancelled ?? 0],
        [],
        ['Fecha', 'Paquetes', 'Transacciones', 'Entregas'],
        ...(summary.series || []).map(point => [point.date, point.packages, point.transactions, point.deliveries]),
      ]);
    } else {
      showToast('Sin datos para exportar todavía', 'info');
      return;
    }

    showToast('✅ Exportación generada', 'success');
  };

  const handleTracking = (shipment: VisibleShipment) => {
    dispatchShipmentTracking(shipmentTrackingDetail(shipment));
  };

  const handleChat = (shipment: VisibleShipment) => {
    setChatShipment(shipment);
  };

  const handleTimeline = (shipment: VisibleShipment) => {
    setTimelineShipment(shipment);
  };

  const handleUserInfo = (participant: PanelAdminParticipant) => {
    setUserInfoParticipant(participant);
  };

  const meta = VIEW_META[view];
  const isDesignView = view === 'design-flowchart'
    || view === 'design-architecture'
    || view === 'design-sequence';

  return (
    <div className={`panel-admin-page${embedded ? ' embedded' : ''}${sidebarHidden ? ' sidebar-collapsed' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <PanelAdminIcon name="check" strokeWidth={2.5} style={{ width: 18, height: 18 }} />
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <PanelAdminTopbar
        userName={userName}
        initials={initialsOf(userName)}
        sidebarHidden={sidebarHidden}
        onToggleSidebar={handleToggleSidebar}
        onNotifications={handleNotifications}
        onProfile={handleProfile}
        onLogout={handleLogout}
      />

      <div className="layout">
        <PanelAdminSidebar
          activeView={view}
          usersCount={summary?.totals.users ?? 0}
          packagesCount={summary?.totals.packages ?? 0}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNavigate={switchView}
        />

        <main className="main">
          <div className="page-header" style={{ display: view === 'routes' ? 'none' : undefined }}>
            <div className="page-title-group">
              <h1 id="adminPageTitle">{meta.title}</h1>
              <p id="adminPageSubtitle">{meta.subtitle}</p>
            </div>
            {view !== 'chatbot' && !isDesignView && (
              <div className="page-actions">
                <button className="btn btn-ghost" id="refreshBtn" type="button" onClick={() => void refreshDashboard()}>
                  <PanelAdminIcon name="refresh" className={refreshing ? 'is-spinning' : undefined} />
                  <span>Actualizar</span>
                </button>
                <button className="btn btn-primary" id="exportBtn" type="button" onClick={exportCurrentView}>
                  <PanelAdminIcon name="export" />
                  <span>Exportar</span>
                </button>
              </div>
            )}
          </div>

          <section className="admin-view" data-admin-view="dashboard" hidden={view !== 'dashboard'}>
            <AdminDashboardView
              summary={summary}
              summaryLoading={summaryLoading}
              summaryError={summaryError}
              nodes={nodes}
              nodesLoading={nodesLoading}
              nodesError={nodesError}
              days={days}
              onDaysChange={changeDays}
              onMetricClick={handleMetricClick}
              onRefreshNodes={() => void loadNodes(false)}
              onRecentEventClick={() => switchView('transactions')}
              onChartPoint={message => showToast(message, 'info')}
            />
          </section>

          <section className="admin-view" data-admin-view="users" hidden={view !== 'users'}>
            <AdminUsersView
              session={session}
              users={users}
              query={usersQuery}
              loading={usersLoading}
              error={usersError}
              onQueryChange={setUsersQuery}
              onRefresh={() => void loadUsers(usersQuery)}
              onNotify={showToast}
            />
          </section>

          <section className="admin-view" data-admin-view="blocked-carriers" hidden={view !== 'blocked-carriers'}>
            <AdminBlockedCarriersView
              session={session}
              carriers={blockedCarriers}
              loading={blockedCarriersLoading}
              error={blockedCarriersError}
              onRefresh={() => void loadBlockedCarriers()}
              onNotify={showToast}
            />
          </section>

          <section className="admin-view" data-admin-view="packages" hidden={view !== 'packages'}>
            <AdminPackagesView
              packages={packages}
              filter={packageFilter}
              loading={packagesLoading}
              error={packagesError}
              onFilterChange={setPackageFilter}
              onRefresh={() => void loadPackages()}
              onTracking={handleTracking}
              onChat={handleChat}
              onTimeline={handleTimeline}
              onUserInfo={handleUserInfo}
            />
          </section>

          <section className="admin-view" data-admin-view="charges" hidden={view !== 'charges'}>
            <AdminChargesView
              session={session}
              shipments={chargeShipments}
              query={chargeQuery}
              loading={chargesLoading}
              error={chargesError}
              detail={chargeDetail}
              detailLoading={chargeDetailLoading}
              detailError={chargeDetailError}
              selectedShipmentId={selectedChargeShipmentId}
              onQueryChange={setChargeQuery}
              onRefresh={() => void loadChargeShipments(chargeQuery)}
              onSelectShipment={shipmentId => void loadChargeDetail(shipmentId)}
              onCollapseShipment={collapseChargeDetail}
              onNotify={showToast}
            />
          </section>

          <section className="admin-view" data-admin-view="finance" hidden={view !== 'finance'}>
            <AdminFinanceDashboardView
              session={session}
              dashboard={financeDashboard}
              loading={financeLoading}
              error={financeError}
              onRefresh={() => void loadFinanceDashboard()}
              onNotify={showToast}
            />
          </section>

          <section className="admin-view" data-admin-view="transactions" hidden={view !== 'transactions'}>
            <AdminTransactionsView
              events={events}
              loading={eventsLoading}
              error={eventsError}
              onRefresh={() => void loadEvents()}
            />
          </section>

          <section className="admin-view" data-admin-view="nodes" hidden={view !== 'nodes'}>
            <AdminNodesView
              nodes={nodes}
              loading={nodesLoading}
              error={nodesError}
              onRefresh={() => void loadNodes(false)}
            />
          </section>

          <section className="admin-view" data-admin-view="version-history" hidden={view !== 'version-history'}>
            <AdminVersionHistoryView
              items={versionHistory}
              loading={versionHistoryLoading}
              error={versionHistoryError}
              onRefresh={() => void loadVersionHistory()}
            />
          </section>

          <section className="admin-view" data-admin-view="metrics" hidden={view !== 'metrics'}>
            <div id="adminMetricsMount"><MetricsPage /></div>
          </section>

          <section className="admin-view" data-admin-view="standard-metrics" hidden={view !== 'standard-metrics'}>
            <div id="adminStandardMetricsMount"><MetricasEstandarPage /></div>
          </section>

          <section className="admin-view" data-admin-view="incident-support" hidden={view !== 'incident-support'}>
            <div id="adminIncidentSupportMount"><ApoyoIncidentePage /></div>
          </section>

          <section className="admin-view" data-admin-view="routes" hidden={view !== 'routes'}>
            <div id="adminRoutesMount"><ShippingRouteListPage /></div>
          </section>

          <section className="admin-view" data-admin-view="support" hidden={view !== 'support'}>
            {view === 'support' && (
              <SupportAdmin session={session} onNotify={showToast} />
            )}
          </section>

          <section className="admin-view" data-admin-view="alarms" hidden={view !== 'alarms'}>
            <AdminAlarmsView
              session={session}
              items={alarms}
              loading={alarmsLoading}
              error={alarmsError}
              onRefresh={() => void loadAlarms()}
            />
          </section>

          <section className="admin-view" data-admin-view="geoeasy-test" hidden={view !== 'geoeasy-test'}>
            {view === 'geoeasy-test' && (
              <TestGeoEasy session={session} onNotify={showToast} />
            )}
          </section>

          <section className="admin-view" data-admin-view="settings" hidden={view !== 'settings'}>
            {view === 'settings' && (
              <AdminSettingsView session={session} onNotify={showToast} />
            )}
          </section>

          <section className="admin-view" data-admin-view="chatbot" hidden={view !== 'chatbot'}>
            {view === 'chatbot' && (
              <AdminChatbotView session={session} />
            )}
          </section>

          <section className="admin-view" data-admin-view="design-flowchart" hidden={view !== 'design-flowchart'}>
            <DesignFlowchartView />
          </section>

          <section className="admin-view" data-admin-view="design-architecture" hidden={view !== 'design-architecture'}>
            <DesignArchitectureView />
          </section>

          <section className="admin-view" data-admin-view="design-sequence" hidden={view !== 'design-sequence'}>
            <DesignSequenceView />
          </section>
        </main>
      </div>

      <footer className="panel-admin-footer" id="panelAdminFooter">
        <span className="panel-admin-footer-copy">
          © {new Date().getFullYear()} NextMindAI S.A.S. Todos los derechos reservados.
        </span>
        <span className="panel-admin-version" id="panelAdminVersion">Versión {APP_VERSION}</span>
        <NextMindLogo className="panel-admin-nextmind-logo" />
      </footer>

      {chatShipment && (
        <AdminShipmentChatModal
          session={session}
          shipment={chatShipment}
          onClose={() => setChatShipment(null)}
        />
      )}

      {timelineShipment && (
        <AdminShipmentTimelineModal
          session={session}
          shipment={timelineShipment}
          onClose={() => setTimelineShipment(null)}
        />
      )}

      {userInfoParticipant && (
        <AdminUserInfoModal
          session={session}
          participant={userInfoParticipant}
          onClose={() => setUserInfoParticipant(null)}
        />
      )}
    </div>
  );
}
