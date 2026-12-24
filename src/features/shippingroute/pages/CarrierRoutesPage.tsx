import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  applyShippingRoutePackageAction,
  getAssignedShippingRoutes,
  getAvailableShippingRoutes,
  getSession,
  submitShippingRouteBid,
  type AvailableShippingRouteDto,
  type ShippingRoutePackageAction,
  type ShippingRouteRecipientDto,
} from '../../../services/auth';
import RouteDeliveryQrModal, { type RouteDeliveryPackage } from '../components/RouteDeliveryQrModal';
import RouteReturnQrModal from '../components/RouteReturnQrModal';
import './shippingroute.css';

function StopSelectAllCheckbox({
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
      className="carrier-route-package-check"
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

function formatMoney(value: number | string | undefined | null) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '$ 0';
  return `$ ${amount.toLocaleString('es-CO')}`;
}

function formatDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export default function CarrierRoutesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const assignedView = searchParams.get('view') === 'assigned';
  const [routes, setRoutes] = useState<AvailableShippingRouteDto[]>([]);
  const [expandedRouteIds, setExpandedRouteIds] = useState<Set<string>>(() => new Set());
  const [expandedStopIds, setExpandedStopIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bidRoute, setBidRoute] = useState<AvailableShippingRouteDto | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [globalAmount, setGlobalAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedPackageIds, setSelectedPackageIds] = useState<Set<string>>(() => new Set());
  const [actionBusyStop, setActionBusyStop] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);
  const [deliveryTarget, setDeliveryTarget] = useState<{
    route: AvailableShippingRouteDto;
    recipient: ShippingRouteRecipientDto;
    packages: RouteDeliveryPackage[];
  } | null>(null);
  const [returnDeliveryTarget, setReturnDeliveryTarget] = useState<{
    route: AvailableShippingRouteDto;
    recipient: ShippingRouteRecipientDto;
    shipmentIds: string[];
  } | null>(null);
  const session = getSession();

  const load = async () => {
    const session = getSession();
    if (!session) {
      setError('Necesitas una sesión activa para ver las rutas.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = assignedView
        ? await getAssignedShippingRoutes(session)
        : await getAvailableShippingRoutes(session);
      setRoutes(rows);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar las rutas disponibles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [assignedView]);

  useEffect(() => {
    if (!assignedView) return;
    const refresh = () => { void load(); };
    window.addEventListener('refresh-available-shipments', refresh);
    window.addEventListener('refresh-sender-shipments', refresh);
    return () => {
      window.removeEventListener('refresh-available-shipments', refresh);
      window.removeEventListener('refresh-sender-shipments', refresh);
    };
  }, [assignedView]);

  useEffect(() => {
    setSelectedPackageIds(new Set());
    setDeliveryTarget(null);
    setExpandedRouteIds(new Set());
    setExpandedStopIds(new Set());
  }, [assignedView]);

  useEffect(() => {
    if (!bidRoute) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [bidRoute]);

  const bidTrips = useMemo(
    () => (
      bidRoute
        ? bidRoute.recipients.flatMap(recipient => (
            recipient.packages.map(pkg => ({ recipient, package: pkg }))
          ))
        : []
    ),
    [bidRoute],
  );

  const total = useMemo(() => (
    bidTrips.reduce((sum, item) => {
      const value = Number(String(amounts[item.package.id] ?? '').replace(',', '.'));
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0)
  ), [amounts, bidTrips]);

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

  const openBid = (route: AvailableShippingRouteDto) => {
    setBidRoute(route);
    setNote(route.my_bid?.note || '');
    setGlobalAmount('');
    const previousTrips = new Map(
      (route.my_bid?.trips ?? []).map(trip => [trip.package_id, String(trip.amount)]),
    );
    const previousDeliveries = new Map(
      (route.my_bid?.deliveries ?? []).map(item => [item.recipient_id, String(item.amount)]),
    );
    const next: Record<string, string> = {};
    route.recipients.forEach(recipient => {
      recipient.packages.forEach(pkg => {
        const amount = previousTrips.get(pkg.id) ?? previousDeliveries.get(recipient.id) ?? '';
        const numeric = Number(String(amount).replace(',', '.'));
        next[pkg.id] = amount !== '' && Number.isFinite(numeric) ? String(numeric) : '';
      });
    });
    setAmounts(next);
    setError('');
  };

  const submitBid = async () => {
    if (!bidRoute) return;
    const session = getSession();
    if (!session) {
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    const trips = bidTrips.map(item => ({
      package_id: item.package.id,
      amount: Number(String(amounts[item.package.id] ?? '').replace(',', '.')),
    }));
    if (trips.length === 0) {
      setError('La ruta no tiene viajes disponibles para pujar.');
      return;
    }
    if (trips.some(item => !Number.isFinite(item.amount) || item.amount <= 0)) {
      setError('Debes presupuestar un valor mayor que cero para cada viaje.');
      return;
    }
    setSaving(true);
    try {
      await submitShippingRouteBid(session, bidRoute.id, trips, note.trim());
      setBidRoute(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible registrar la puja.');
    } finally {
      setSaving(false);
    }
  };

  const applyGlobalAmount = () => {
    const value = Number(String(globalAmount).replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Ingresa un valor mayor que cero para el flete global.');
      return;
    }
    setAmounts(Object.fromEntries(
      bidTrips.map(item => [item.package.id, String(value)]),
    ));
    setError('');
  };

  const openPickup = (shipmentId: string, code: string) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { shipmentId, code, mode: 'pickup' },
    }));
  };

  const openStopPickup = (route: AvailableShippingRouteDto, index: number) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { mode: 'pickup', code: `${route.code}-P${index + 1}` },
    }));
  };

  const openStopReturnScan = (route: AvailableShippingRouteDto, index: number) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { mode: 'return', code: `${route.code}-P${index + 1}` },
    }));
  };

  const openReceipt = (route: AvailableShippingRouteDto, recipientId: string) => {
    navigate(
      `/app/ruta-recibo?routeId=${encodeURIComponent(route.id)}&recipientId=${encodeURIComponent(recipientId)}`,
    );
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

  const clearSelection = (ids: string[]) => {
    setSelectedPackageIds(current => {
      const next = new Set(current);
      ids.forEach(id => next.delete(id));
      return next;
    });
  };

  const applyStopAction = async (
    route: AvailableShippingRouteDto,
    recipient: ShippingRouteRecipientDto,
    action: 'ENTREGAR' | 'INCIDENTE',
  ) => {
    if (actionBusyStop) return;
    const selected = recipient.packages.filter(pkg => selectedPackageIds.has(pkg.id));
    if (selected.length === 0) {
      setActionFeedback({
        type: 'error',
        title: 'Sin paquetes seleccionados',
        message: `Selecciona al menos un paquete de la parada ${recipient.name}.`,
      });
      return;
    }
    const invalid = selected.filter(pkg => pkg.status !== 'EN_TRANSITO');
    if (invalid.length > 0) {
      setActionFeedback({
        type: 'error',
        title: 'Estado de paquete no válido',
        message: `Para ${action} los paquetes deben estar en estado EN TRÁNSITO. Revisa: ${invalid
          .map(pkg => `${pkg.shipment_code} (${STATUS_LABELS[pkg.status] || pkg.status})`)
          .join(', ')}.`,
      });
      return;
    }

    if (action === 'ENTREGAR') {
      setDeliveryTarget({
        route,
        recipient,
        packages: selected.map(pkg => ({
          packageId: pkg.id,
          shipmentId: pkg.shipment_id,
          code: pkg.shipment_code,
        })),
      });
      return;
    }

    if (!session) {
      setActionFeedback({
        type: 'error',
        title: 'Sesión no disponible',
        message: 'Inicia sesión nuevamente para ejecutar la acción.',
      });
      return;
    }

    const ids = selected.map(pkg => pkg.id);
    setActionBusyStop(recipient.id);
    try {
      const updated = await applyShippingRoutePackageAction(session, route.id, action, ids);
      setRoutes(current => current.map(item => (item.id === updated.id ? updated : item)));
      clearSelection(ids);
      setActionFeedback({
        type: 'success',
        title: 'Acción ejecutada',
        message: `Se aplicó INCIDENTE a ${ids.length} paquete(s) de la parada ${recipient.name}.`,
      });
    } catch (cause) {
      setActionFeedback({
        type: 'error',
        title: 'No se pudo ejecutar la acción',
        message: cause instanceof Error ? cause.message : 'Intenta nuevamente.',
      });
    } finally {
      setActionBusyStop(null);
    }
  };

  const validateDelivery = async (): Promise<boolean> => {
    if (!deliveryTarget || !session) return false;
    const rows = await getAssignedShippingRoutes(session);
    const updatedRoute = rows.find(item => item.id === deliveryTarget.route.id);
    if (updatedRoute) {
      setRoutes(current => current.map(item => (item.id === updatedRoute.id ? updatedRoute : item)));
    }
    const ids = new Set(deliveryTarget.packages.map(pkg => pkg.packageId));
    const packages = updatedRoute?.recipients.flatMap(recipient => recipient.packages)
      .filter(pkg => ids.has(pkg.id)) ?? [];
    return packages.length === ids.size && packages.every(pkg => pkg.status === 'ENTREGADO');
  };

  const closeDelivery = (delivered: boolean) => {
    if (deliveryTarget) {
      clearSelection(deliveryTarget.packages.map(pkg => pkg.packageId));
    }
    setDeliveryTarget(null);
    if (delivered) {
      setActionFeedback({
        type: 'success',
        title: 'Entrega confirmada',
        message: 'El receptor confirmó la entrega de los paquetes seleccionados.',
      });
    }
  };

  return (
    <div className={`shipping-route-page carrier-routes-page${assignedView ? ' assigned' : ' available'}`}>
      <header className="shipping-route-header">
        <div>
          <span className="shipping-route-kicker">Pujas por rutas</span>
          <h1>{assignedView ? 'Rutas asignadas' : 'Rutas disponibles'}</h1>
        </div>
        <div className="shipping-route-header-actions">
          <button type="button" className="shipping-route-link" onClick={() => void load()}>
            Actualizar
          </button>
        </div>
      </header>

      <div className="carrier-route-tabs" role="tablist" aria-label="Rutas del transportador">
        <button
          type="button"
          role="tab"
          aria-selected={!assignedView}
          className={`carrier-route-tab${!assignedView ? ' active' : ''}`}
          onClick={() => setSearchParams({})}
        >
          Disponibles
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={assignedView}
          className={`carrier-route-tab${assignedView ? ' active' : ''}`}
          onClick={() => setSearchParams({ view: 'assigned' })}
        >
          Asignadas
        </button>
      </div>

      {error && <p className="shipping-route-error" role="alert">{error}</p>}

      {loading ? (
        <p className="shipping-route-empty">{assignedView ? 'Cargando rutas asignadas…' : 'Cargando rutas disponibles…'}</p>
      ) : routes.length === 0 ? (
        <div className="shipping-route-empty-card">
          <p>{assignedView ? 'No tienes rutas asignadas todavía.' : 'No hay rutas disponibles para pujar.'}</p>
        </div>
      ) : (
        <ul
          className="route-tree carrier-route-tree"
          aria-label={assignedView ? 'Rutas asignadas' : 'Rutas disponibles'}
        >
          {routes.map(route => {
            const routeOpen = expandedRouteIds.has(route.id);
            return (
              <li key={route.id} className="route-tree-route carrier-route-route">
                <div className="route-tree-route-row">
                  <button
                    type="button"
                    className="route-tree-toggle route-tree-route-toggle shipping-route-master-item carrier-route-master-item"
                    onClick={() => toggleRoute(route.id)}
                    aria-expanded={routeOpen}
                    aria-controls={`carrier-route-stops-${route.id}`}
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
                      <span className="route-tree-meta">
                        {route.my_bid
                          ? `${assignedView ? 'Puja aceptada' : 'Tu puja'}: ${formatMoney(route.my_bid.total_amount)} · ${route.my_bid.status}`
                          : (assignedView ? 'Ruta asignada' : 'Sin puja registrada')}
                      </span>
                    </span>
                  </button>

                  {!assignedView && (
                    <div className="route-tree-route-actions">
                      <button type="button" className="shipping-route-primary" onClick={() => openBid(route)}>
                        {route.my_bid ? 'Actualizar puja' : 'Pujar por la ruta'}
                      </button>
                    </div>
                  )}
                </div>

                {routeOpen && (
                  <div className="route-tree-route-content" id={`carrier-route-stops-${route.id}`}>
                    {route.recipients.length === 0 ? (
                      <p className="shipping-route-empty">Esta ruta no tiene paradas asignadas.</p>
                    ) : (
                      <ul className="route-tree-stops carrier-route-recipients" aria-label={`Paradas de la ruta ${route.code}`}>
                        {route.recipients.map((recipient, index) => {
                          const stopOpen = expandedStopIds.has(recipient.id);
                          const returnPackages = recipient.packages.filter(pkg => pkg.status === 'DEVOLUCION');
                          const returnInTransit = recipient.packages.filter(
                            pkg => pkg.status === 'DEVOLUCION_EN_TRANSITO',
                          );
                          return (
                            <li key={recipient.id} className="route-tree-stop carrier-route-stop">
                              <div className="route-tree-stop-row">
                                <button
                                  type="button"
                                  className="route-tree-toggle route-tree-stop-toggle"
                                  onClick={() => toggleStop(recipient.id)}
                                  aria-expanded={stopOpen}
                                  aria-controls={`carrier-stop-packages-${recipient.id}`}
                                >
                                  <span className={`route-tree-chevron${stopOpen ? ' open' : ''}`} aria-hidden="true">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                      <polyline points="6 9 12 15 18 9" />
                                    </svg>
                                  </span>
                                  <span className="route-tree-stop-summary">
                                    <strong>Parada {index + 1} · {recipient.name}</strong>
                                    <span>{recipient.address}</span>
                                  </span>
                                  <span className="route-tree-stop-meta">
                                    <span className={`shipping-route-badge ${recipient.status.toLowerCase()}`}>
                                      {STATUS_LABELS[recipient.status] || recipient.status}
                                    </span>
                                    <span className="route-tree-count">{recipient.packages.length} paquete(s)</span>
                                  </span>
                                </button>

                                {assignedView && (
                                  <div className="route-tree-stop-actions carrier-route-stop-tools">
                                    <label className="carrier-route-select-all">
                                      <StopSelectAllCheckbox
                                        checked={recipient.packages.length > 0 && recipient.packages.every(pkg => selectedPackageIds.has(pkg.id))}
                                        indeterminate={recipient.packages.some(pkg => selectedPackageIds.has(pkg.id)) && !recipient.packages.every(pkg => selectedPackageIds.has(pkg.id))}
                                        onChange={() => toggleStopSelection(recipient)}
                                        label={`Seleccionar todos los paquetes de la parada ${index + 1}`}
                                      />
                                      <span>Todos</span>
                                    </label>
                                    {['ENTREGADO', 'DEVOLUCION_RECIBIDA', 'CERRADO'].includes(recipient.status) && (
                                      <button
                                        type="button"
                                        className="carrier-route-receipt"
                                        onClick={() => openReceipt(route, recipient.id)}
                                      >
                                        VER RECIBO
                                      </button>
                                    )}
                                    {returnPackages.length > 0 && (
                                      <button
                                        type="button"
                                        className="carrier-route-return"
                                        onClick={() => openStopReturnScan(route, index)}
                                      >
                                        Aceptar devolución
                                      </button>
                                    )}
                                    {returnInTransit.length > 0 && (
                                      <button
                                        type="button"
                                        className="carrier-route-return"
                                        onClick={() => setReturnDeliveryTarget({
                                          route,
                                          recipient,
                                          shipmentIds: returnInTransit.map(pkg => pkg.shipment_id),
                                        })}
                                      >
                                        Entregar devolución
                                      </button>
                                    )}
                                    {returnPackages.length === 0 && returnInTransit.length === 0 && recipient.packages.some(pkg => pkg.status === 'EN_TRANSITO') && (
                                      <select
                                        className="carrier-route-stop-action"
                                        value=""
                                        disabled={actionBusyStop === recipient.id}
                                        onChange={event => {
                                          const action = event.target.value as 'ENTREGAR' | 'INCIDENTE' | '';
                                          if (!action) return;
                                          void applyStopAction(route, recipient, action);
                                        }}
                                        aria-label={`Acción para la parada ${index + 1}`}
                                      >
                                        <option value="">{actionBusyStop === recipient.id ? 'Procesando…' : 'Acción'}</option>
                                        <option value="ENTREGAR">ENTREGAR</option>
                                        <option value="INCIDENTE">INCIDENTE</option>
                                      </select>
                                    )}
                                    {recipient.packages.some(pkg => pkg.status === 'PENDIENTE_RECOGIDA') && (
                                      <button
                                        type="button"
                                        className="carrier-route-pickup"
                                        onClick={() => openStopPickup(route, index)}
                                      >
                                        Recoger parada
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {stopOpen && (
                                <div
                                  className="route-tree-stop-content"
                                  id={`carrier-stop-packages-${recipient.id}`}
                                  role="region"
                                  aria-label={`Paquetes de la parada ${recipient.name}`}
                                >
                                  <div className="carrier-route-package-list route-tree-packages">
                                    {recipient.packages.map(item => (
                                      <div key={item.id} className="carrier-route-package">
                                        {assignedView && (
                                          <input
                                            type="checkbox"
                                            className="carrier-route-package-check"
                                            checked={selectedPackageIds.has(item.id)}
                                            onChange={() => togglePackageSelection(item.id)}
                                            aria-label={`Seleccionar paquete ${item.shipment_code}`}
                                          />
                                        )}
                                        <div className="carrier-route-package-info">
                                          <div className="carrier-route-package-title">
                                            <strong>{item.shipment_code}</strong>
                                            {assignedView && (
                                              <span className={`shipping-route-badge ${item.status.toLowerCase()}`}>
                                                {STATUS_LABELS[item.status] || item.status}
                                              </span>
                                            )}
                                          </div>
                                          <span>{item.description} · {Number(item.weight_kg)} kg</span>
                                        </div>
                                        <div className="carrier-route-package-actions">
                                          {!assignedView && (
                                            <span className={`shipping-route-badge ${item.status.toLowerCase()}`}>
                                              {STATUS_LABELS[item.status] || item.status}
                                            </span>
                                          )}
                                          {assignedView && (
                                            <button
                                              type="button"
                                              className="carrier-route-pickup"
                                              onClick={() => openPickup(item.shipment_id, item.shipment_code)}
                                              disabled={item.status !== 'PENDIENTE_RECOGIDA'}
                                              title={item.status === 'PENDIENTE_RECOGIDA'
                                                ? 'Iniciar recogida del paquete'
                                                : 'El paquete ya no está pendiente de recogida'}
                                            >
                                              Recogida
                                            </button>
                                          )}
                                        </div>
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

      {bidRoute && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setBidRoute(null);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-bid-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="routeBidTitle"
          >
            <h2 id="routeBidTitle">Pujar por la ruta {bidRoute.code}</h2>
            <p>Presupuesta el valor del flete para cada viaje. El total es la sumatoria de los viajes.</p>
            <div className="shipping-route-bid-global">
              <label>
                <span>Valor de flete global</span>
                <small>Se aplicará a cada uno de los {bidTrips.length} viajes de la ruta.</small>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  step="1"
                  value={globalAmount}
                  onChange={event => setGlobalAmount(event.target.value)}
                  placeholder="Valor por viaje"
                />
              </label>
              <button
                type="button"
                className="shipping-route-primary"
                onClick={applyGlobalAmount}
                disabled={bidTrips.length === 0}
              >
                Pujar para todos los viajes
              </button>
            </div>
            <div className="shipping-route-bid-deliveries">
              {bidRoute.recipients.map((recipient, index) => (
                recipient.packages.length > 0 && (
                  <div key={recipient.id} className="shipping-route-bid-stop">
                    <div className="shipping-route-bid-stop-header">
                      <strong>Parada {index + 1} · {recipient.name}</strong>
                      <small>{recipient.address}</small>
                    </div>
                    {recipient.packages.map(pkg => (
                      <label key={pkg.id} className="shipping-route-bid-row">
                        <span>
                          Viaje {pkg.shipment_code}
                          <small>{pkg.description} · {Number(pkg.weight_kg)} kg</small>
                        </span>
                        <input
                          className="form-input"
                          type="number"
                          min="0"
                          step="1"
                          value={amounts[pkg.id] ?? ''}
                          onChange={event => setAmounts(current => ({ ...current, [pkg.id]: event.target.value }))}
                          placeholder="Valor flete viaje"
                        />
                      </label>
                    ))}
                  </div>
                )
              ))}
            </div>
            <label className="shipping-route-field">Nota (opcional)
              <textarea
                className="form-input shipping-route-bid-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={event => setNote(event.target.value)}
                placeholder="Detalles de tu oferta"
              />
            </label>
            {error && <p className="shipping-route-error" role="alert">{error}</p>}
            <div className="shipping-route-bid-total">
              <span>Total de la puja</span>
              <strong>{formatMoney(total)}</strong>
            </div>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={() => setBidRoute(null)}>
                Cancelar
              </button>
              <button type="button" className="shipping-route-primary" onClick={() => void submitBid()} disabled={saving}>
                {saving ? 'Enviando…' : 'Enviar puja'}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {deliveryTarget && session && (
        <RouteDeliveryQrModal
          route={{ id: deliveryTarget.route.id, code: deliveryTarget.route.code }}
          recipient={{ id: deliveryTarget.recipient.id, name: deliveryTarget.recipient.name }}
          packages={deliveryTarget.packages}
          carrier={{ id: session.user.id, name: session.user.name, email: session.user.email }}
          onClose={() => closeDelivery(false)}
          onValidate={validateDelivery}
          onDelivered={() => clearSelection(deliveryTarget.packages.map(pkg => pkg.packageId))}
        />
      )}

      {returnDeliveryTarget && (
        <RouteReturnQrModal
          route={{ id: returnDeliveryTarget.route.id, code: returnDeliveryTarget.route.code }}
          recipient={{
            id: returnDeliveryTarget.recipient.id,
            name: returnDeliveryTarget.recipient.name,
          }}
          shipmentIds={returnDeliveryTarget.shipmentIds}
          variant="carrier"
          onClose={() => setReturnDeliveryTarget(null)}
        />
      )}

      {actionFeedback && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setActionFeedback(null);
          }}
        >
          <section
            className={`shipping-route-modal shipping-route-action-modal ${actionFeedback.type}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="carrierActionFeedbackTitle"
          >
            <h2 id="carrierActionFeedbackTitle">{actionFeedback.title}</h2>
            <p>{actionFeedback.message}</p>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-primary" onClick={() => setActionFeedback(null)}>
                Entendido
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
