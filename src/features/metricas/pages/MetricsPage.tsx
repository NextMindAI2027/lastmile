import { useEffect, useMemo, useState } from 'react';
import {
  getAdminMetrics,
  getSession,
  type AdminMetrics,
  type MetricsGranularity,
} from '../../../services/auth';
import './metrics.css';

const roleLabels: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportador',
  receptor: 'Receptor',
  administrador: 'Administrador',
  desconocido: 'Sin perfil',
};

const statusLabels: Record<string, string> = {
  EN_PUJA: 'En puja',
  PENDIENTE_RECOGIDA: 'Pendiente de recogida',
  EN_TRANSITO: 'En tránsito',
  DEVOLUCION: 'En devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  INCIDENTE: 'Con incidente',
  NO_ENTREGADO: 'No entregado',
  ENTREGADO: 'Entregado',
  CERRADO: 'Cerrado',
};

function formatNumber(value: number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(value)}${suffix}`;
}

function formatBucket(bucket: string, granularity: MetricsGranularity): string {
  if (granularity === 'day') {
    return new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short' }).format(new Date(`${bucket}T12:00:00`));
  }
  if (granularity === 'month') {
    return new Intl.DateTimeFormat('es-CO', { month: 'short', year: 'numeric' }).format(new Date(`${bucket}-15T12:00:00`));
  }
  return bucket;
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article className="metrics-card">
      <span className="metrics-card-label">{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

export default function MetricsPage() {
  const [granularity, setGranularity] = useState<MetricsGranularity>('day');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const session = getSession();
    if (!session || !session.user.is_admin) {
      setError('Solo un administrador puede consultar las métricas globales.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getAdminMetrics(session, granularity)
      .then(result => {
        if (!cancelled) setMetrics(result);
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'No fue posible cargar las métricas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [granularity]);

  const maxShipments = useMemo(
    () => Math.max(...(metrics?.series.map(point => point.shipments) ?? [1]), 1),
    [metrics],
  );
  const maxTransitions = useMemo(
    () => Math.max(...(metrics?.series.map(point => point.transitions) ?? [1]), 1),
    [metrics],
  );

  return (
    <main className="metrics-page">
      <header className="metrics-header">
        <div>
          <p className="metrics-eyebrow">Análisis operativo</p>
          <h1>Métricas de envíos</h1>
          <p>Indicadores calculados a partir del timeline, las transiciones, las entregas y las calificaciones.</p>
        </div>
        <label className="metrics-period-control">
          <span>Periodo de agrupación</span>
          <select value={granularity} onChange={event => setGranularity(event.target.value as MetricsGranularity)}>
            <option value="day">Día · últimos 30 días</option>
            <option value="month">Mes · desde el año anterior</option>
            <option value="year">Año · últimos 5 años</option>
          </select>
        </label>
      </header>

      {loading && <div className="metrics-state">Cargando métricas…</div>}
      {error && <div className="metrics-state metrics-state-error">{error}</div>}

      {metrics && !loading && (
        <>
          <section className="metrics-grid metrics-grid-main" aria-label="Indicadores principales">
            <MetricCard label="Envíos creados" value={formatNumber(metrics.totals.shipments_created)} detail={`${metrics.period.start} → ${metrics.period.end}`} />
            <MetricCard label="Entregas" value={formatNumber(metrics.totals.deliveries)} detail={`${formatNumber(metrics.totals.on_time_delivery_rate, '%')} en tiempo`} />
            <MetricCard label="Transiciones" value={formatNumber(metrics.totals.transitions)} detail={`${formatNumber(metrics.totals.average_transition_hours, ' h')} promedio entre estados`} />
            <MetricCard label="Tiempo medio de entrega" value={formatNumber(metrics.totals.average_delivery_hours, ' h')} detail="Desde creación hasta entrega" />
            <MetricCard label="Tiempo hasta recogida" value={formatNumber(metrics.totals.average_time_to_pickup_hours, ' h')} />
            <MetricCard label="Tiempo en tránsito" value={formatNumber(metrics.totals.average_time_in_transit_hours, ' h')} />
            <MetricCard label="Pujas" value={formatNumber(metrics.totals.bids)} />
            <MetricCard label="Incidentes" value={formatNumber(metrics.totals.incidents)} />
          </section>

          <section className="metrics-panel">
            <div className="metrics-panel-heading">
              <div><h2>Volumen y actividad</h2><p>Comparación de creación, entrega y transiciones por periodo.</p></div>
            </div>
            <div className="metrics-chart" role="img" aria-label="Gráfico de envíos y transiciones">
              {metrics.series.map(point => (
                <div className="metrics-chart-column" key={point.bucket} title={`${point.bucket}: ${point.shipments} envíos, ${point.transitions} transiciones`}>
                  <div className="metrics-chart-bars">
                    <span className="metrics-bar metrics-bar-shipments" style={{ height: `${(point.shipments / maxShipments) * 100}%` }} />
                    <span className="metrics-bar metrics-bar-transitions" style={{ height: `${(point.transitions / maxTransitions) * 100}%` }} />
                  </div>
                  <small>{formatBucket(point.bucket, granularity)}</small>
                  <b>{point.deliveries} entregas</b>
                </div>
              ))}
            </div>
            <div className="metrics-legend"><span><i className="metrics-dot shipments" /> Envíos</span><span><i className="metrics-dot transitions" /> Transiciones</span></div>
          </section>

          <div className="metrics-two-columns">
            <section className="metrics-panel">
              <div className="metrics-panel-heading"><div><h2>Entregas por tipo de receptor</h2><p>Permite medir el uso de receptores registrados y terceros.</p></div></div>
              <div className="recipient-split">
                <div><strong>{metrics.totals.registered_recipient_deliveries}</strong><span>Registrados</span></div>
                <div><strong>{metrics.totals.unregistered_recipient_deliveries}</strong><span>No registrados</span></div>
              </div>
            </section>
            <section className="metrics-panel">
              <div className="metrics-panel-heading"><div><h2>Estado actual</h2><p>Distribución de envíos incluidos hasta el cierre del periodo.</p></div></div>
              <div className="status-list">
                {metrics.status_distribution.map(item => <div key={item.status}><span>{statusLabels[item.status] ?? item.status}</span><b>{item.count}</b></div>)}
              </div>
            </section>
          </div>

          <div className="metrics-two-columns">
            <section className="metrics-panel">
              <div className="metrics-panel-heading"><div><h2>Calificaciones por actor</h2><p>Promedio de puntualidad, estado del paquete y comunicación.</p></div></div>
              <div className="metrics-table-wrap"><table><thead><tr><th>Actor</th><th>Calif.</th><th>Promedio</th><th>Puntualidad</th><th>Paquete</th><th>Comunicación</th></tr></thead><tbody>
                {metrics.ratings_by_actor.map(item => <tr key={item.actor_role}><td>{roleLabels[item.actor_role] ?? item.actor_role}</td><td>{item.ratings_count}</td><td>{formatNumber(item.average, ' / 5')}</td><td>{formatNumber(item.punctuality, ' / 5')}</td><td>{formatNumber(item.package_condition, ' / 5')}</td><td>{formatNumber(item.communication, ' / 5')}</td></tr>)}
              </tbody></table></div>
            </section>
            <section className="metrics-panel">
              <div className="metrics-panel-heading"><div><h2>Intervalos del timeline</h2><p>Tiempo promedio, mínimo y máximo entre transiciones.</p></div></div>
              <div className="metrics-table-wrap"><table><thead><tr><th>Transición</th><th>N</th><th>Prom.</th><th>Mín.</th><th>Máx.</th></tr></thead><tbody>
                {metrics.transition_intervals.slice(0, 12).map(item => <tr key={`${item.from_status}-${item.to_status}`}><td>{statusLabels[item.from_status ?? ''] ?? item.from_status ?? 'Inicio'} → {statusLabels[item.to_status] ?? item.to_status}</td><td>{item.count}</td><td>{formatNumber(item.average_hours, ' h')}</td><td>{formatNumber(item.minimum_hours, ' h')}</td><td>{formatNumber(item.maximum_hours, ' h')}</td></tr>)}
              </tbody></table></div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
