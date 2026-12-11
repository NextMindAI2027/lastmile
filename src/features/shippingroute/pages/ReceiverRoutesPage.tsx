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
        <div className="receiver-route-list">
          {routes.map(route => (
            <article key={route.id} className="receiver-route-card">
              <header className="receiver-route-header">
                <div>
                  <h2>Ruta {route.code}</h2>
                  <p>
                    {formatDate(route.created_at)} · {route.total_packages} paquete(s) ·{' '}
                    {route.total_recipients} parada(s)
                  </p>
                </div>
                <span className={`shipping-route-badge ${route.status.toLowerCase()}`}>
                  {STATUS_LABELS[route.status] || route.status}
                </span>
              </header>

              {route.recipients.map((recipient, index) => {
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
                  <section key={recipient.id} className="receiver-route-stop">
                    <header className="receiver-route-stop-header">
                      <div>
                        <strong>Parada {index + 1} · {recipient.name}</strong>
                        <span>{recipient.address}</span>
                      </div>
                      <span className={`shipping-route-badge ${recipient.status.toLowerCase()}`}>
                        {STATUS_LABELS[recipient.status] || recipient.status}
                      </span>
                    </header>

                    <div className="receiver-route-packages">
                      {recipient.packages.map(pkg => (
                        <div key={pkg.id} className="receiver-route-package">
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
                        </div>
                      ))}
                    </div>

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
                  </section>
                );
              })}
            </article>
          ))}
        </div>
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
