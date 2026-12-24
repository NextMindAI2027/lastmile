import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getReceiverShippingRoutes, getSession, type ShippingRouteDto } from '../../../services/auth';
import RouteReturnQrModal from '../components/RouteReturnQrModal';
import './shippingroute.css';

const STATUS_LABELS: Record<string, string> = {
  BORRADOR: 'BORRADOR',
  EN_PUJA: 'EN PUJA',
  EN_TRANSITO: 'EN TRÁNSITO',
  ENTREGADO: 'ENTREGADO',
  DEVOLUCION: 'DEVOLUCIÓN',
  DEVOLUCION_EN_TRANSITO: 'DEVOLUCIÓN EN TRÁNSITO',
  DEVOLUCION_RECIBIDA: 'DEVOLUCIÓN RECIBIDA',
  INCIDENTE: 'INCIDENTE',
  PENDIENTE_RECOGIDA: 'PEND. RECOGIDA',
  CANCELADA: 'CANCELADA',
  CERRADO: 'CERRADO',
};

function formatDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export default function ReceiverRoutesPage() {
  const navigate = useNavigate();
  const [routes, setRoutes] = useState<ShippingRouteDto[]>([]);
  const [expandedRouteIds, setExpandedRouteIds] = useState<Set<string>>(() => new Set());
  const [expandedStopIds, setExpandedStopIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [returnTarget, setReturnTarget] = useState<{
    route: ShippingRouteDto;
    recipientId: string;
    recipientName: string;
    shipmentIds: string[];
  } | null>(null);

  const load = async () => {
    const session = getSession();
    if (!session) {
      setError('Necesitas una sesión activa para ver las rutas.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = await getReceiverShippingRoutes(session);
      setRoutes(rows);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar las rutas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener('refresh-receptor-shipments', refresh);
    window.addEventListener('refresh-available-shipments', refresh);
    return () => {
      window.removeEventListener('refresh-receptor-shipments', refresh);
      window.removeEventListener('refresh-available-shipments', refresh);
    };
  }, []);

  const toggleRoute = (routeId: string) => {
    setExpandedRouteIds(current => {
      const next = new Set(current);
      if (next.has(routeId)) next.delete(routeId);
      else next.add(routeId);
      return next;
    });
  };

  const toggleStop = (recipientId: string) => {
    setExpandedStopIds(current => {
      const next = new Set(current);
      if (next.has(recipientId)) next.delete(recipientId);
      else next.add(recipientId);
      return next;
    });
  };

  const openDeliveryScan = (route: ShippingRouteDto, index: number) => {
    window.dispatchEvent(new CustomEvent('open-scan-panel', {
      detail: { mode: 'delivery', code: `${route.code}-P${index + 1}` },
    }));
  };

  const openReceipt = (route: ShippingRouteDto, recipientId: string) => {
    navigate(
      `/app/ruta-recibo?routeId=${encodeURIComponent(route.id)}&recipientId=${encodeURIComponent(recipientId)}`,
    );
  };

  return (
    <div className="shipping-route-page receiver-routes-page">
      <header className="shipping-route-header">
        <div>
          <span className="shipping-route-kicker">Entregas por ruta</span>
          <h1>Mis rutas recibidas</h1>
        </div>
        <div className="shipping-route-header-actions">
          <button type="button" className="shipping-route-link" onClick={() => void load()}>
            Actualizar
          </button>
        </div>
      </header>

      {error && <p className="shipping-route-error" role="alert">{error}</p>}

      {loading ? (
        <p className="shipping-route-empty">Cargando rutas…</p>
      ) : routes.length === 0 ? (
        <div className="shipping-route-empty-card">
          <p>No tienes rutas con paquetes asignados.</p>
        </div>
      ) : (
        <ul className="route-tree receiver-route-tree" aria-label="Rutas recibidas">
          {routes.map(route => {
            const routeOpen = expandedRouteIds.has(route.id);
            return (
              <li key={route.id} className="route-tree-route receiver-route-route">
                <div className="route-tree-route-row">
                  <button
                    type="button"
                    className="route-tree-toggle route-tree-route-toggle receiver-route-master-item"
                    onClick={() => toggleRoute(route.id)}
                    aria-expanded={routeOpen}
                    aria-controls={`receiver-route-stops-${route.id}`}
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
                        {formatDate(route.created_at)} · {route.total_packages} paquete(s) · {route.total_recipients} parada(s)
                      </span>
                    </span>
                  </button>
                </div>

                {routeOpen && (
                  <div className="route-tree-route-content" id={`receiver-route-stops-${route.id}`}>
                    {route.recipients.length === 0 ? (
                      <p className="shipping-route-empty">Esta ruta no tiene paradas asignadas.</p>
                    ) : (
                      <ul className="route-tree-stops receiver-route-stops" aria-label={`Paradas de la ruta ${route.code}`}>
                        {route.recipients.map((recipient, index) => {
                          const stopOpen = expandedStopIds.has(recipient.id);
                          const pendingDelivery = recipient.packages.some(pkg => pkg.status === 'EN_TRANSITO');
                          const returnPackages = recipient.packages.filter(pkg => pkg.status === 'DEVOLUCION');
                          const returnInTransit = recipient.packages.some(
                            pkg => pkg.status === 'DEVOLUCION_EN_TRANSITO',
                          );
                          const returnReceived = recipient.packages.length > 0
                            && recipient.packages.every(
                              pkg => pkg.status === 'DEVOLUCION_RECIBIDA' || pkg.status === 'CERRADO',
                            );
                          const delivered = recipient.packages.length > 0
                            && recipient.packages.every(
                              pkg => pkg.status === 'ENTREGADO' || pkg.status === 'CERRADO',
                            );
                          return (
                            <li key={recipient.id} className="route-tree-stop receiver-route-stop">
                              <div className="route-tree-stop-row">
                                <button
                                  type="button"
                                  className="route-tree-toggle route-tree-stop-toggle"
                                  onClick={() => toggleStop(recipient.id)}
                                  aria-expanded={stopOpen}
                                  aria-controls={`receiver-stop-packages-${recipient.id}`}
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
                                    <span className="route-tree-count">
                                      {recipient.packages.length} paquete(s)
                                    </span>
                                  </span>
                                </button>
                              </div>

                              {stopOpen && (
                                <div
                                  className="route-tree-stop-content"
                                  id={`receiver-stop-packages-${recipient.id}`}
                                  role="region"
                                  aria-label={`Paquetes de la parada ${recipient.name}`}
                                >
                                  <ul className="route-tree-packages receiver-route-packages">
                                    {recipient.packages.map(pkg => (
                                      <li key={pkg.id} className="receiver-route-package">
                                        <div>
                                          <strong>{pkg.shipment_code}</strong>
                                          <span>{pkg.description} · {Number(pkg.weight_kg)} kg</span>
                                        </div>
                                        <div className="receiver-route-package-meta">
                                          <span className={`shipping-route-badge ${pkg.status.toLowerCase()}`}>
                                            {STATUS_LABELS[pkg.status] || pkg.status}
                                          </span>
                                          <span>{formatDate(pkg.actual_delivery_at)}</span>
                                        </div>
                                      </li>
                                    ))}
                                  </ul>

                                  <footer className="receiver-route-actions">
                                    {pendingDelivery && (
                                      <button
                                        type="button"
                                        className="shipping-route-primary"
                                        onClick={() => openDeliveryScan(route, index)}
                                      >
                                        Recibir parada
                                      </button>
                                    )}
                                    {returnPackages.length > 0 && (
                                      <button
                                        type="button"
                                        className="shipping-route-primary"
                                        onClick={() => setReturnTarget({
                                          route,
                                          recipientId: recipient.id,
                                          recipientName: recipient.name,
                                          shipmentIds: returnPackages.map(pkg => pkg.shipment_id),
                                        })}
                                      >
                                        Generar QR devolución
                                      </button>
                                    )}
                                    {returnInTransit && (
                                      <p className="receiver-route-hint">
                                        Devolución en tránsito. El transportador debe generar el QR de entrega de la devolución.
                                      </p>
                                    )}
                                    {(delivered || returnReceived) && (
                                      <button
                                        type="button"
                                        className="shipping-route-secondary"
                                        onClick={() => openReceipt(route, recipient.id)}
                                      >
                                        Ver recibo
                                      </button>
                                    )}
                                    {returnReceived && (
                                      <p className="receiver-route-hint">
                                        Devolución recibida por el remitente.
                                      </p>
                                    )}
                                    {!pendingDelivery && !delivered && !returnReceived && returnPackages.length === 0 && !returnInTransit && (
                                      <p className="receiver-route-hint">
                                        La parada aún no está disponible para recibir. Espera el QR de entrega del transportador.
                                      </p>
                                    )}
                                  </footer>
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

      {returnTarget && (
        <RouteReturnQrModal
          route={returnTarget.route}
          recipient={{ id: returnTarget.recipientId, name: returnTarget.recipientName }}
          shipmentIds={returnTarget.shipmentIds}
          variant="receiver"
          onClose={() => setReturnTarget(null)}
        />
      )}
    </div>
  );
}
