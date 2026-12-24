import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  acceptShippingRouteBid,
  applyShippingRoutePackageAction,
  cancelShippingRoute,
  closeShippingRouteRecipient,
  getSession,
  getShippingRouteBids,
  getShippingRoutes,
  publishShippingRoute,
  releaseShippingRoute,
  type RouteBidDto,
  type ShippingRouteDto,
  type ShippingRoutePackageAction,
  type ShippingRouteRecipientDto,
} from '../../../services/auth';
import RoutePickupEvidenceModal, { type RoutePickupPackage } from '../components/RoutePickupEvidenceModal';
import './shippingroute.css';

type ActionFeedback = {
  type: 'success' | 'error';
  title: string;
  message: string;
};

function StopSelectAll({
  checked,
  indeterminate,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="shipping-route-package-check"
      checked={checked}
      onChange={onChange}
      aria-label={label}
    />
  );
}

const STATUS_LABELS: Record<string, string> = {
  BORRADOR: 'BORRADOR',
  EN_PUJA: 'EN PUJA',
  EN_TRANSITO: 'EN TRÁNSITO',
  DEVOLUCION: 'DEVOLUCIÓN',
  DEVOLUCION_EN_TRANSITO: 'DEVOLUCIÓN EN TRÁNSITO',
  DEVOLUCION_RECIBIDA: 'DEVOLUCIÓN RECIBIDA',
  ENTREGADO: 'ENTREGADO',
  INCIDENTE: 'INCIDENTE',
  PENDIENTE_RECOGIDA: 'PEND. RECOGIDA',
  CANCELADA: 'CANCELADA',
  CERRADO: 'CERRADO',
};

const BID_STATUS_LABELS: Record<string, string> = {
  OFRECIDA: 'OFRECIDA',
  ACEPTADA: 'ACEPTADA',
  RECHAZADA: 'NO SELECCIONADA',
  LIBERADA: 'LIBERADA',
  CANCELADA: 'CANCELADA',
};

function formatDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function formatMoney(value: number | string | undefined | null) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '$ 0';
  return `$ ${amount.toLocaleString('es-CO')}`;
}

export default function ShippingRouteListPage() {
  const navigate = useNavigate();
  const session = getSession();
  const role = String(session?.user?.role || '').trim().toLowerCase();
  const usageType = String(session?.user?.usage_type || '').trim().toLowerCase();
  const isPremium = String(session?.user?.account_type || '').trim().toLowerCase() === 'premium'
    || session?.user?.account_type_id === 2;
  const canCreateRoutes = Boolean(session?.user?.is_admin)
    || role === 'admin'
    || role === 'administrador'
    || (role === 'remitente' && (usageType === 'empresarial' || isPremium));
  const [routes, setRoutes] = useState<ShippingRouteDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedRouteIds, setExpandedRouteIds] = useState<Set<string>>(() => new Set());
  const [expandedStopIds, setExpandedStopIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recipientFilter, setRecipientFilter] = useState('all');
  const [routeFilter, setRouteFilter] = useState('');
  const [bidsOpen, setBidsOpen] = useState(false);
  const [bids, setBids] = useState<RouteBidDto[]>([]);
  const [bidsLoading, setBidsLoading] = useState(false);
  const [bidsError, setBidsError] = useState('');
  const [success, setSuccess] = useState('');
  const [pendingBid, setPendingBid] = useState<RouteBidDto | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [routeActionBusy, setRouteActionBusy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<ShippingRouteDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [releaseTarget, setReleaseTarget] = useState<ShippingRouteDto | null>(null);
  const [closeTarget, setCloseTarget] = useState<{
    route: ShippingRouteDto;
    recipient: ShippingRouteRecipientDto;
  } | null>(null);
  const [selectedPackageIds, setSelectedPackageIds] = useState<Set<string>>(() => new Set());
  const [actionBusyStop, setActionBusyStop] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<ActionFeedback | null>(null);
  const [pickupTarget, setPickupTarget] = useState<{
    recipientName: string;
    routeId: string;
    recipientId: string;
    groupCode: string;
    carrierId: string | null;
    packages: RoutePickupPackage[];
  } | null>(null);

  const load = async (silent = false) => {
    const session = getSession();
    if (!session) {
      setError('Necesitas una sesión activa para ver las rutas.');
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const rows = await getShippingRoutes(session);
      setRoutes(rows);
      setSelectedId(current => current && rows.some(row => row.id === current) ? current : rows[0]?.id ?? null);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar las rutas.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const refresh = () => { void load(true); };
    window.addEventListener('refresh-sender-shipments', refresh);
    window.addEventListener('refresh-receptor-shipments', refresh);
    window.addEventListener('refresh-available-shipments', refresh);
    return () => {
      window.removeEventListener('refresh-sender-shipments', refresh);
      window.removeEventListener('refresh-receptor-shipments', refresh);
      window.removeEventListener('refresh-available-shipments', refresh);
    };
  }, []);

  useEffect(() => {
    setSelectedPackageIds(current => {
      if (current.size === 0) return current;
      const valid = new Set(
        routes.flatMap(route => route.recipients.flatMap(item => item.packages.map(pkg => pkg.id))),
      );
      const next = new Set([...current].filter(id => valid.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [routes]);

  const recipientNames = useMemo(() => (
    Array.from(new Set(routes.flatMap(route => route.recipients.map(item => item.name))))
      .sort((a, b) => a.localeCompare(b, 'es'))
  ), [routes]);

  const filteredRoutes = useMemo(() => {
    const routeTerm = routeFilter.trim().toLowerCase();
    return routes.filter(route => {
      const matchesRoute = !routeTerm || route.code.toLowerCase().includes(routeTerm);
      const matchesRecipient = recipientFilter === 'all'
        || route.recipients.some(item => item.name === recipientFilter);
      return matchesRoute && matchesRecipient;
    });
  }, [routes, recipientFilter, routeFilter]);

  const selected = routes.find(route => route.id === selectedId) ?? null;
  const routePackageStatuses = (route: ShippingRouteDto) => (
    route.recipients.flatMap(recipient => recipient.packages.map(pkg => pkg.status))
  );
  const canCancelRoute = (route: ShippingRouteDto) => (
    ['BORRADOR', 'EN_PUJA', 'PENDIENTE_RECOGIDA'].includes(route.status)
    && routePackageStatuses(route).every(status => ['EN_PUJA', 'PENDIENTE_RECOGIDA'].includes(status))
  );
  const canReleaseRoute = (route: ShippingRouteDto) => {
    const statuses = routePackageStatuses(route);
    return route.status === 'PENDIENTE_RECOGIDA'
      && statuses.length > 0
      && statuses.every(status => status === 'PENDIENTE_RECOGIDA');
  };
  const toggleRoute = (routeId: string) => {
    setExpandedRouteIds(current => {
      const next = new Set(current);
      if (next.has(routeId)) next.delete(routeId);
      else next.add(routeId);
      return next;
    });
  };
  const toggleStop = (stopId: string) => {
    setExpandedStopIds(current => {
      const next = new Set(current);
      if (next.has(stopId)) next.delete(stopId);
      else next.add(stopId);
      return next;
    });
  };

  const togglePackageSelection = (packageId: string) => {
    setSelectedPackageIds(current => {
      const next = new Set(current);
      if (next.has(packageId)) next.delete(packageId);
      else next.add(packageId);
      return next;
    });
  };

  const toggleStopSelection = (recipient: ShippingRouteRecipientDto) => {
    const ids = recipient.packages.map(pkg => pkg.id);
    const allSelected = ids.length > 0 && ids.every(id => selectedPackageIds.has(id));
    setSelectedPackageIds(current => {
      const next = new Set(current);
      if (allSelected) ids.forEach(id => next.delete(id));
      else ids.forEach(id => next.add(id));
      return next;
    });
  };

  const applyStopAction = async (
    route: ShippingRouteDto,
    recipient: ShippingRouteRecipientDto,
    action: ShippingRoutePackageAction,
    stopIndex: number,
  ) => {
    if (actionBusyStop) return;
    const stopIds = recipient.packages
      .filter(pkg => selectedPackageIds.has(pkg.id))
      .map(pkg => pkg.id);
    if (stopIds.length === 0) {
      setActionResult({
        type: 'error',
        title: 'Sin paquetes seleccionados',
        message: `Selecciona al menos un paquete de la parada ${recipient.name} para ejecutar la acción ${action}.`,
      });
      return;
    }
    const expectedStatus = action === 'RECOGER' ? 'PENDIENTE_RECOGIDA' : 'EN_TRANSITO';
    const invalid = recipient.packages.filter(
      pkg => stopIds.includes(pkg.id) && pkg.status !== expectedStatus,
    );
    if (invalid.length > 0) {
      setActionResult({
        type: 'error',
        title: 'Estado de paquete no válido',
        message: `Para ${action} los paquetes deben estar en estado ${STATUS_LABELS[expectedStatus]}. Revisa: ${invalid
          .map(pkg => `${pkg.shipment_code} (${STATUS_LABELS[pkg.status] || pkg.status})`)
          .join(', ')}.`,
      });
      return;
    }
    if (action === 'RECOGER') {
      const pickupPackages: RoutePickupPackage[] = recipient.packages
        .filter(pkg => stopIds.includes(pkg.id))
        .map(pkg => ({
          packageId: pkg.id,
          shipmentId: pkg.shipment_id,
          code: pkg.shipment_code,
          description: pkg.description,
        }));
      setPickupTarget({
        recipientName: recipient.name,
        routeId: route.id,
        recipientId: recipient.id,
        groupCode: `${route.code}-P${stopIndex + 1}`,
        carrierId: route.carrier_id ?? null,
        packages: pickupPackages,
      });
      return;
    }
    const session = getSession();
    if (!session) {
      setActionResult({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para ejecutar la acción.',
      });
      return;
    }

    setActionBusyStop(recipient.id);
    try {
      const updated = await applyShippingRoutePackageAction(session, route.id, action, stopIds);
      setRoutes(current => current.map(route => (route.id === updated.id ? updated : route)));
      setSelectedPackageIds(current => {
        const next = new Set(current);
        stopIds.forEach(id => next.delete(id));
        return next;
      });
      setActionResult({
        type: 'success',
        title: 'Acción ejecutada',
        message: `Se aplicó ${action} a ${stopIds.length} paquete(s) de la parada ${recipient.name}.`,
      });
    } catch (cause) {
      setActionResult({
        type: 'error',
        title: 'No se pudo ejecutar la acción',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setActionBusyStop(null);
    }
  };

  const loadBids = async (routeId: string) => {
    const session = getSession();
    if (!session) {
      setBidsError('Necesitas una sesión activa para ver las pujas.');
      return;
    }
    setBidsLoading(true);
    setBidsError('');
    try {
      const rows = await getShippingRouteBids(session, routeId);
      const order: Record<string, number> = { OFRECIDA: 0, ACEPTADA: 1, RECHAZADA: 2 };
      setBids(
        [...rows].sort((a, b) => {
          const rank = (order[a.status] ?? 3) - (order[b.status] ?? 3);
          if (rank !== 0) return rank;
          return Number(a.total_amount) - Number(b.total_amount);
        }),
      );
    } catch (cause) {
      setBidsError(cause instanceof Error ? cause.message : 'No fue posible cargar las pujas.');
    } finally {
      setBidsLoading(false);
    }
  };

  const openBids = (route: ShippingRouteDto) => {
    setSelectedId(route.id);
    setBidsOpen(true);
    setBids([]);
    setSuccess('');
    void loadBids(route.id);
  };

  const confirmAcceptBid = async () => {
    if (!pendingBid || !selected) return;
    const session = getSession();
    if (!session) {
      setBidsError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    const bid = pendingBid;
    setAcceptingId(bid.id);
    setBidsError('');
    try {
      await acceptShippingRouteBid(session, selected.id, bid.id);
      setPendingBid(null);
      setSuccess(
        `Puja de ${bid.carrier_name || 'Transportador'} aceptada por ${formatMoney(bid.total_amount)}.`,
      );
      await loadBids(selected.id);
      await load(true);
    } catch (cause) {
      setBidsError(cause instanceof Error ? cause.message : 'No fue posible aceptar la puja.');
    } finally {
      setAcceptingId(null);
    }
  };

  const publishRoute = async (route: ShippingRouteDto) => {
    const session = getSession();
    if (!session) {
      setActionResult({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para publicar la ruta.',
      });
      return;
    }
    setRouteActionBusy(true);
    try {
      const updated = await publishShippingRoute(session, route.id);
      setRoutes(current => current.map(item => (item.id === updated.id ? updated : item)));
      setSuccess(`Ruta ${updated.code} publicada. Ya está disponible para pujas.`);
    } catch (cause) {
      setActionResult({
        type: 'error',
        title: 'No se pudo publicar la ruta',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setRouteActionBusy(false);
    }
  };

  const confirmCancelRoute = async () => {
    if (!cancelTarget) return;
    const session = getSession();
    if (!session) {
      setActionResult({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para cancelar la ruta.',
      });
      return;
    }
    setRouteActionBusy(true);
    try {
      const updated = await cancelShippingRoute(session, cancelTarget.id, cancelReason);
      setRoutes(current => current.map(item => (item.id === updated.id ? updated : item)));
      setSuccess(`Ruta ${updated.code} cancelada.`);
      setCancelTarget(null);
      setCancelReason('');
    } catch (cause) {
      setActionResult({
        type: 'error',
        title: 'No se pudo cancelar la ruta',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setRouteActionBusy(false);
    }
  };

  const confirmReleaseRoute = async () => {
    if (!releaseTarget) return;
    const session = getSession();
    if (!session) {
      setActionResult({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para liberar la ruta.',
      });
      return;
    }
    setRouteActionBusy(true);
    try {
      const updated = await releaseShippingRoute(session, releaseTarget.id);
      setRoutes(current => current.map(item => (item.id === updated.id ? updated : item)));
      setSuccess(`Ruta ${updated.code} liberada. Puedes seleccionar otra puja.`);
      setReleaseTarget(null);
    } catch (cause) {
      setActionResult({
        type: 'error',
        title: 'No se pudo liberar la ruta',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setRouteActionBusy(false);
    }
  };

  const confirmCloseRecipient = async () => {
    if (!closeTarget) return;
    const session = getSession();
    if (!session) {
      setActionResult({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para cerrar la parada.',
      });
      return;
    }
    setRouteActionBusy(true);
    try {
      const updated = await closeShippingRouteRecipient(
        session,
        closeTarget.route.id,
        closeTarget.recipient.id,
      );
      setRoutes(current => current.map(item => (item.id === updated.id ? updated : item)));
      setSuccess(`Parada ${closeTarget.recipient.name} cerrada.`);
      setCloseTarget(null);
    } catch (cause) {
      setActionResult({
        type: 'error',
        title: 'No se pudo cerrar la parada',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setRouteActionBusy(false);
    }
  };

  const openReturnReceiveScan = (route: ShippingRouteDto, index: number) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { mode: 'return-delivery', code: `${route.code}-P${index + 1}` },
    }));
  };

  const openPickupQr = (shipmentId: string, code: string) => {
    window.dispatchEvent(new CustomEvent('open-shipment-qr', {
      detail: { shipmentId, code },
    }));
  };

  return (
    <div className="shipping-route-page shipping-route-list-page">
      <header className="shipping-route-header">
        <div>
          <span className="shipping-route-kicker">Rutas con varios destinatarios</span>
          <h1>Mis rutas de envío</h1>
        </div>
        <div className="shipping-route-header-actions">
          <button type="button" className="shipping-route-link" onClick={() => void load()}>Actualizar</button>
          <button
            type="button"
            className="shipping-route-primary"
            onClick={() => navigate('/app/ruta')}
            disabled={!canCreateRoutes}
            title={canCreateRoutes ? undefined : 'Disponible para cuentas Empresarial o Premium'}
          >
            Nueva ruta
          </button>
        </div>
      </header>

      {error && <p className="shipping-route-error" role="alert">{error}</p>}
      {success && <p className="shipping-route-success" role="status">{success}</p>}

      <div className="shipping-route-list-filters">
        <label className="shipping-route-field">Destinatario
          <select className="form-input" value={recipientFilter} onChange={event => setRecipientFilter(event.target.value)}>
            <option value="all">Todos los destinatarios</option>
            {recipientNames.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="shipping-route-field">ID de la Ruta
          <input
            className="form-input"
            value={routeFilter}
            onChange={event => setRouteFilter(event.target.value)}
            placeholder="Ej. A1B2C3D4"
          />
        </label>
      </div>

      {loading ? (
        <p className="shipping-route-empty">Cargando rutas…</p>
      ) : routes.length === 0 ? (
        <div className="shipping-route-empty-card">
          <p>No tienes rutas creadas todavía.</p>
          {!canCreateRoutes && (
            <p className="shipping-route-empty">
              La creación de rutas está disponible solo para cuentas Empresarial o Premium.
            </p>
          )}
          <button
            type="button"
            className="shipping-route-primary"
            onClick={() => navigate('/app/ruta')}
            disabled={!canCreateRoutes}
            title={canCreateRoutes ? undefined : 'Disponible para cuentas Empresarial o Premium'}
          >
            Crear la primera ruta
          </button>
        </div>
      ) : (
        <div className="route-tree-list">
          {filteredRoutes.length === 0 ? (
            <p className="shipping-route-empty">No hay rutas que coincidan con los filtros.</p>
          ) : (
            <ul className="route-tree shipping-route-tree" aria-label="Rutas de envío">
              {filteredRoutes.map(route => {
                const routeOpen = expandedRouteIds.has(route.id);
                const canCancel = canCancelRoute(route);
                const canRelease = canReleaseRoute(route);
                return (
                  <li key={route.id} className="route-tree-route shipping-route-route">
                    <div className="route-tree-route-row">
                      <button
                        type="button"
                        className={`route-tree-toggle route-tree-route-toggle shipping-route-master-item${routeOpen ? ' active' : ''}`}
                        onClick={() => toggleRoute(route.id)}
                        aria-expanded={routeOpen}
                        aria-controls={`sender-route-stops-${route.id}`}
                      >
                        <span className={`route-tree-chevron${routeOpen ? ' open' : ''}`} aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </span>
                        <span className="route-tree-route-summary">
                          <span className="route-tree-route-title">
                            <strong>Ruta {route.code}</strong>
                            <span className={`shipping-route-badge ${route.status.toLowerCase()}`}>
                              {STATUS_LABELS[route.status] || route.status}
                            </span>
                          </span>
                          <span className="route-tree-meta">
                            {formatDate(route.created_at)} · {route.total_recipients} parada(s) · {route.total_packages} paquete(s)
                          </span>
                        </span>
                      </button>

                      <div className="route-tree-route-actions">
                        {route.status === 'BORRADOR' && (
                          <button
                            type="button"
                            className="shipping-route-primary"
                            onClick={() => void publishRoute(route)}
                            disabled={routeActionBusy}
                          >
                            {routeActionBusy ? 'Publicando…' : 'Publicar ruta'}
                          </button>
                        )}
                        {canRelease && (
                          <button
                            type="button"
                            className="shipping-route-secondary"
                            onClick={() => setReleaseTarget(route)}
                            disabled={routeActionBusy}
                          >
                            Liberar transportador
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            className="shipping-route-danger"
                            onClick={() => {
                              setCancelReason('');
                              setCancelTarget(route);
                            }}
                            disabled={routeActionBusy}
                          >
                            Cancelar ruta
                          </button>
                        )}
                        {(route.bid_count ?? 0) > 0 && (
                          <button type="button" className="shipping-route-bids-button" onClick={() => openBids(route)}>
                            Ver pujas ({route.bid_count})
                          </button>
                        )}
                      </div>
                    </div>

                    {routeOpen && (
                      <div className="route-tree-route-content" id={`sender-route-stops-${route.id}`}>
                        {route.recipients.length === 0 ? (
                          <p className="shipping-route-empty">Esta ruta no tiene paradas asignadas.</p>
                        ) : (
                          <ul className="route-tree-stops shipping-route-stops" aria-label={`Paradas de la ruta ${route.code}`}>
                            {route.recipients.map((recipient, index) => {
                              const stopOpen = expandedStopIds.has(recipient.id);
                              const returnInTransit = recipient.packages.some(
                                pkg => pkg.status === 'DEVOLUCION_EN_TRANSITO',
                              );
                              const closeable = recipient.packages.length > 0
                                && recipient.packages.every(
                                  pkg => ['ENTREGADO', 'DEVOLUCION_RECIBIDA', 'CERRADO'].includes(pkg.status),
                                )
                                && recipient.packages.some(pkg => pkg.status !== 'CERRADO');
                              return (
                                <li key={recipient.id} className="route-tree-stop shipping-route-stop">
                                  <div className="route-tree-stop-row">
                                    <button
                                      type="button"
                                      className="route-tree-toggle route-tree-stop-toggle"
                                      onClick={() => toggleStop(recipient.id)}
                                      aria-expanded={stopOpen}
                                      aria-controls={`sender-stop-packages-${recipient.id}`}
                                    >
                                      <span className={`route-tree-chevron${stopOpen ? ' open' : ''}`} aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                          <polyline points="6 9 12 15 18 9" />
                                        </svg>
                                      </span>
                                      <span className="route-tree-stop-summary">
                                        <strong><span className="shipping-route-stop">Parada {index + 1}</span> · {recipient.name}</strong>
                                        <span>
                                          {recipient.address}
                                          {recipient.email ? ` · ${recipient.email}` : ''}
                                          {recipient.phone ? ` · ${recipient.phone}` : ''}
                                        </span>
                                      </span>
                                      <span className="route-tree-stop-meta">
                                        <span className={`shipping-route-badge ${recipient.status.toLowerCase()}`}>
                                          {STATUS_LABELS[recipient.status] || recipient.status}
                                        </span>
                                        <span className="route-tree-count">
                                          {recipient.packages.length} paquete(s)
                                        </span>
                                      </span>
                                    </button>

                                    <div className="route-tree-stop-actions shipping-route-stop-actions">
                                      {!returnInTransit && !closeable && route.carrier_id && !['BORRADOR', 'CANCELADA', 'CERRADO'].includes(route.status) && (
                                        <select
                                          className="shipping-route-stop-action"
                                          value=""
                                          disabled={actionBusyStop === recipient.id}
                                          onChange={event => {
                                            const action = event.target.value as ShippingRoutePackageAction | '';
                                            if (!action) return;
                                            void applyStopAction(route, recipient, action, index);
                                          }}
                                          aria-label={`Acción para la parada ${index + 1}`}
                                        >
                                          <option value="">{actionBusyStop === recipient.id ? 'Procesando…' : 'Acción'}</option>
                                          <option value="RECOGER">PREPARAR RECOGIDA</option>
                                          <option value="INCIDENTE">INCIDENTE</option>
                                        </select>
                                      )}
                                      {returnInTransit && (
                                        <button
                                          type="button"
                                          className="shipping-route-primary"
                                          onClick={() => openReturnReceiveScan(route, index)}
                                        >
                                          Recibir devolución
                                        </button>
                                      )}
                                      {closeable && (
                                        <button
                                          type="button"
                                          className="shipping-route-secondary"
                                          onClick={() => setCloseTarget({ route, recipient })}
                                          disabled={routeActionBusy}
                                        >
                                          {recipient.packages.every(pkg => pkg.status === 'DEVOLUCION_RECIBIDA')
                                            ? 'Cerrar devolución'
                                            : 'Cerrar parada'}
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {stopOpen && (
                                    <div
                                      className="route-tree-stop-content"
                                      id={`sender-stop-packages-${recipient.id}`}
                                      role="region"
                                      aria-label={`Paquetes de la parada ${recipient.name}`}
                                    >
                                      <div className="shipping-route-package-table">
                                        <div className="shipping-route-package-row shipping-route-package-head">
                                          <span className="shipping-route-package-select">
                                            <StopSelectAll
                                              checked={recipient.packages.length > 0 && recipient.packages.every(pkg => selectedPackageIds.has(pkg.id))}
                                              indeterminate={recipient.packages.some(pkg => selectedPackageIds.has(pkg.id)) && !recipient.packages.every(pkg => selectedPackageIds.has(pkg.id))}
                                              onChange={() => toggleStopSelection(recipient)}
                                              label={`Seleccionar todos los paquetes de la parada ${index + 1}`}
                                            />
                                            <span className="shipping-route-select-label">Todos</span>
                                          </span>
                                          <span>Paquete</span>
                                          <span>Descripción</span>
                                          <span>Peso</span>
                                          <span>Estado</span>
                                          <span>Entrega</span>
                                          <span>Recogida</span>
                                        </div>
                                        {recipient.packages.map(item => (
                                          <div key={item.id} className="shipping-route-package-row">
                                            <span className="shipping-route-package-select">
                                              <input
                                                type="checkbox"
                                                className="shipping-route-package-check"
                                                checked={selectedPackageIds.has(item.id)}
                                                onChange={() => togglePackageSelection(item.id)}
                                                aria-label={`Seleccionar paquete ${item.shipment_code}`}
                                              />
                                            </span>
                                            <span className="shipping-route-package-code">
                                              <button
                                                type="button"
                                                onClick={() => window.dispatchEvent(new CustomEvent('open-shipment-timeline', {
                                                  detail: {
                                                    shipmentId: item.shipment_id,
                                                    code: item.shipment_code,
                                                    origin: '',
                                                    destination: recipient.address,
                                                    status: item.status,
                                                    recipientName: recipient.name,
                                                  },
                                                }))}
                                              >
                                                {item.shipment_code}
                                              </button>
                                            </span>
                                            <span>{item.description}</span>
                                            <span>{Number(item.weight_kg)} kg</span>
                                            <span className={`shipping-route-badge ${item.status.toLowerCase()}`}>
                                              {STATUS_LABELS[item.status] || item.status}
                                            </span>
                                            <span>{formatDate(item.actual_delivery_at)}</span>
                                            <span>
                                              {item.status === 'PENDIENTE_RECOGIDA' ? (
                                                <button
                                                  type="button"
                                                  className="shipping-route-qr-button"
                                                  onClick={() => openPickupQr(item.shipment_id, item.shipment_code)}
                                                >
                                                  RECOGIDA
                                                </button>
                                              ) : null}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {pickupTarget && (
        <RoutePickupEvidenceModal
          recipientName={pickupTarget.recipientName}
          routeId={pickupTarget.routeId}
          recipientId={pickupTarget.recipientId}
          carrierId={pickupTarget.carrierId}
          groupCode={pickupTarget.groupCode}
          packages={pickupTarget.packages}
          onClose={() => setPickupTarget(null)}
          onSaved={() => {
            const packageIds = new Set(pickupTarget.packages.map(pkg => pkg.packageId));
            setSelectedPackageIds(current => {
              const next = new Set(current);
              packageIds.forEach(id => next.delete(id));
              return next;
            });
          }}
        />
      )}

      {cancelTarget && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !routeActionBusy) setCancelTarget(null);
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancelRouteTitle"
          >
            <h2 id="cancelRouteTitle">Cancelar ruta {cancelTarget.code}</h2>
            <p>
              Se cancelarán todos los paquetes y las pujas de la ruta. Esta acción no se puede deshacer.
            </p>
            <label className="shipping-route-field">Motivo (opcional)
              <textarea
                className="form-input shipping-route-bid-note"
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={event => setCancelReason(event.target.value)}
                placeholder="Ej. la ruta fue creada por error"
              />
            </label>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setCancelTarget(null)}
                disabled={routeActionBusy}
              >
                Volver
              </button>
              <button
                type="button"
                className="shipping-route-danger"
                onClick={() => void confirmCancelRoute()}
                disabled={routeActionBusy}
              >
                {routeActionBusy ? 'Cancelando…' : 'Sí, cancelar ruta'}
              </button>
            </div>
          </section>
        </div>
      )}

      {releaseTarget && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !routeActionBusy) setReleaseTarget(null);
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="releaseRouteTitle"
          >
            <h2 id="releaseRouteTitle">Liberar transportador</h2>
            <p>
              La ruta {releaseTarget.code} volverá a estar disponible para recibir pujas. Los paquetes
              quedarán nuevamente en puja.
            </p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setReleaseTarget(null)}
                disabled={routeActionBusy}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="shipping-route-primary"
                onClick={() => void confirmReleaseRoute()}
                disabled={routeActionBusy}
              >
                {routeActionBusy ? 'Liberando…' : 'Sí, liberar'}
              </button>
            </div>
          </section>
        </div>
      )}

      {closeTarget && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !routeActionBusy) setCloseTarget(null);
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="closeRecipientTitle"
          >
            <h2 id="closeRecipientTitle">Cerrar parada</h2>
            <p>
              Se cerrarán los paquetes de {closeTarget.recipient.name}. La parada quedará fuera de
              las operaciones activas.
            </p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setCloseTarget(null)}
                disabled={routeActionBusy}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="shipping-route-primary"
                onClick={() => void confirmCloseRecipient()}
                disabled={routeActionBusy}
              >
                {routeActionBusy ? 'Cerrando…' : 'Sí, cerrar parada'}
              </button>
            </div>
          </section>
        </div>
      )}

      {actionResult && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setActionResult(null);
          }}
        >
          <section
            className={`shipping-route-modal shipping-route-action-modal ${actionResult.type}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="routeActionFeedbackTitle"
          >
            <h2 id="routeActionFeedbackTitle">{actionResult.title}</h2>
            <p>{actionResult.message}</p>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-primary" onClick={() => setActionResult(null)}>
                Entendido
              </button>
            </div>
          </section>
        </div>
      )}

      {bidsOpen && selected && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setBidsOpen(false);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-bids-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="routeBidsTitle"
          >
            <header className="shipping-route-bids-header">
              <div>
                <h2 id="routeBidsTitle">Pujas de la ruta {selected.code}</h2>
                <p>{bids.length} oferta(s) recibida(s) de transportadores.</p>
              </div>
              <button type="button" className="shipping-route-link" onClick={() => void loadBids(selected.id)}>
                Actualizar
              </button>
            </header>

            {bidsError && <p className="shipping-route-error" role="alert">{bidsError}</p>}

            {bidsLoading ? (
              <p className="shipping-route-empty">Cargando pujas…</p>
            ) : bids.length === 0 ? (
              <div className="shipping-route-empty-card">
                <p>Esta ruta todavía no tiene pujas de transportadores.</p>
              </div>
            ) : (
              <div className="shipping-route-bids-list">
                {bids.map(bid => (
                  <article key={bid.id} className={`shipping-route-bid-card ${bid.status.toLowerCase()}`}>
                    <header className="shipping-route-bid-card-header">
                      <div>
                        <strong>{bid.carrier_name || 'Transportador'}</strong>
                        <span>{formatDate(bid.created_at)}</span>
                      </div>
                      <span className={`shipping-route-bid-status ${bid.status.toLowerCase()}`}>
                        {BID_STATUS_LABELS[bid.status] || bid.status}
                      </span>
                    </header>

                    <ul className="shipping-route-bid-detail-list">
                      {(bid.trips ?? []).length > 0 ? (
                        (bid.trips ?? []).map(trip => (
                          <li key={trip.package_id}>
                            <span>
                              Viaje {trip.package_code}
                              <small>{trip.description} · {trip.recipient_name}</small>
                            </span>
                            <strong>{formatMoney(trip.amount)}</strong>
                          </li>
                        ))
                      ) : (
                        bid.deliveries.map(delivery => (
                          <li key={delivery.recipient_id}>
                            <span>{delivery.recipient_name}</span>
                            <strong>{formatMoney(delivery.amount)}</strong>
                          </li>
                        ))
                      )}
                    </ul>

                    {bid.note && <p className="shipping-route-bid-comment">{bid.note}</p>}

                    <footer className="shipping-route-bid-card-footer">
                      <span className="shipping-route-bid-total">
                        {'Total '}
                        <strong>{formatMoney(bid.total_amount)}</strong>
                      </span>
                      {bid.status === 'OFRECIDA' && selected.status === 'EN_PUJA' ? (
                        <button
                          type="button"
                          className="shipping-route-primary"
                          onClick={() => setPendingBid(bid)}
                        >
                          Seleccionar puja
                        </button>
                      ) : (
                        <span className={`shipping-route-bid-tag ${bid.status.toLowerCase()}`}>
                          {bid.status === 'ACEPTADA' ? 'Puja aceptada' : 'No seleccionada'}
                        </span>
                      )}
                    </footer>
                  </article>
                ))}
              </div>
            )}

            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={() => setBidsOpen(false)}>
                Cerrar
              </button>
            </div>
          </section>
        </div>
      )}

      {pendingBid && selected && (
        <div
          className="shipping-route-modal-overlay shipping-route-confirm-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !acceptingId) setPendingBid(null);
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="acceptBidTitle"
          >
            <h2 id="acceptBidTitle">Aceptar puja</h2>
            <p>
              ¿Deseas aceptar la puja de <strong>{pendingBid.carrier_name || 'Transportador'}</strong> por{' '}
              <strong>{formatMoney(pendingBid.total_amount)}</strong> para la ruta {selected.code}?
            </p>
            <p className="shipping-route-hint">
              Al aceptarla, las demás pujas de la ruta quedarán rechazadas y la ruta pasará a pendiente de recogida.
            </p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setPendingBid(null)}
                disabled={Boolean(acceptingId)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="shipping-route-primary"
                onClick={() => void confirmAcceptBid()}
                disabled={Boolean(acceptingId)}
              >
                {acceptingId ? 'Aceptando…' : 'Aceptar puja'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
