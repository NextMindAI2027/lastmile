import { useEffect, useState } from 'react';
import { getAdminStandardMetrics, getSession, type AdminStandardMetrics, type StandardMetric } from '../../../services/auth';
import './metricas-estandar.css';

const groups: Record<string, string[]> = {
  'Eficiencia operativa': ['fadr', 'otd', 'cost_per_delivery', 'stops_per_hour', 'retry_rate'],
  'Círculo de confianza': ['carrier_reputation', 'incident_rate', 'retention_post_failure'],
  'Recogida y experiencia': ['pickup_first_attempt', 'eta_accuracy', 'exception_resolution', 'delivery_contacts'],
};

function displayValue(metric: StandardMetric): string {
  if (metric.value === null) return 'N/D';
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(metric.value)} ${metric.unit}`.trim();
}

function MetricStandardCard({ metric }: { metric: StandardMetric }) {
  return (
    <article className={`standard-metric-card ${metric.value === null ? 'is-unavailable' : ''}`}>
      <span>{metric.label}</span>
      <strong>{displayValue(metric)}</strong>
      <small>{metric.formula}</small>
      {metric.note && <em>{metric.note}</em>}
    </article>
  );
}

export default function MetricasEstandarPage() {
  const [data, setData] = useState<AdminStandardMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const session = getSession();
    if (!session || !session.user.is_admin) {
      setError('Solo un administrador puede consultar las métricas estándar.');
      return;
    }
    void getAdminStandardMetrics(session).then(setData).catch(reason => setError(reason instanceof Error ? reason.message : 'No fue posible cargar las métricas.'));
  }, []);

  const byKey = new Map((data?.metrics ?? []).map(metric => [metric.key, metric]));

  return (
    <main className="standard-metrics-page">
      <header className="standard-metrics-header">
        <div>
          <p>Panel Admin · Métricas</p>
          <h1>Métricas Estándar</h1>
          <span>Indicadores de eficiencia, confianza, recogida y experiencia de última milla.</span>
        </div>
        {data && <strong>{data.period.start} → {data.period.end}</strong>}
      </header>
      {error && <div className="standard-metrics-state error">{error}</div>}
      {!data && !error && <div className="standard-metrics-state">Cargando métricas estándar…</div>}
      {data && Object.entries(groups).map(([group, keys]) => (
        <section className="standard-metrics-section" key={group}>
          <div className="standard-metrics-section-title"><h2>{group}</h2><span>{keys.length} indicadores</span></div>
          <div className="standard-metrics-grid">
            {keys.map(key => byKey.get(key)).filter((metric): metric is StandardMetric => Boolean(metric)).map(metric => <MetricStandardCard key={metric.key} metric={metric} />)}
          </div>
        </section>
      ))}
    </main>
  );
}
