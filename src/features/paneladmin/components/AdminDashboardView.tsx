import type { AdminNode, AdminSummary } from '../../../services/auth';
import {
  formatDateTime,
  formatNumber,
  RANGE_OPTIONS,
  roleClass,
  roleIcon,
  roleLabel,
} from '../utils/paneladmin.helpers';
import AdminSummaryChart from './AdminSummaryChart';
import PanelAdminIcon, { type PanelAdminIconName } from './PanelAdminIcon';
import { AdminActivePill, AdminEmptyRow } from './AdminTableParts';

type Props = {
  summary: AdminSummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  nodes: AdminNode[];
  nodesLoading: boolean;
  nodesError: string | null;
  days: number;
  onDaysChange: (days: number) => void;
  onMetricClick: (metric: string) => void;
  onRefreshNodes: () => void;
  onRecentEventClick: () => void;
  onChartPoint: (message: string) => void;
};

type Sparkline = {
  color: string;
  gradientId?: string;
  fill?: string;
  area: string;
  line: string;
};

type MetricCardConfig = {
  metric: string;
  id: string;
  label: string;
  value: number;
  icon: PanelAdminIconName;
  iconClass: string;
  valueClass: string;
  trend: string;
  trendClass: string;
  trendId?: string;
  sparkline: Sparkline;
};

const SPARKLINES: Record<string, Sparkline> = {
  packages: {
    color: '#818cf8',
    gradientId: 'sparkGrad1',
    area: 'M0,28 L10,24 L20,26 L30,20 L40,22 L50,16 L60,18 L70,12 L80,14 L90,8 L100,10 L100,36 L0,36 Z',
    line: 'M0,28 L10,24 L20,26 L30,20 L40,22 L50,16 L60,18 L70,12 L80,14 L90,8 L100,10',
  },
  routes: {
    color: '#22d3ee',
    gradientId: 'sparkGradRoutes',
    area: 'M0,30 L10,27 L20,25 L30,22 L40,20 L50,17 L60,15 L70,12 L80,10 L90,7 L100,6 L100,36 L0,36 Z',
    line: 'M0,30 L10,27 L20,25 L30,22 L40,20 L50,17 L60,15 L70,12 L80,10 L90,7 L100,6',
  },
  transactions: {
    color: '#22d3ee',
    gradientId: 'sparkGrad2',
    area: 'M0,20 L10,22 L20,18 L30,24 L40,16 L50,20 L60,14 L70,18 L80,12 L90,16 L100,10 L100,36 L0,36 Z',
    line: 'M0,20 L10,22 L20,18 L30,24 L40,16 L50,20 L60,14 L70,18 L80,12 L90,16 L100,10',
  },
  block: {
    color: '#a78bfa',
    gradientId: 'sparkGrad3',
    area: 'M0,18 L10,20 L20,16 L30,18 L40,14 L50,16 L60,12 L70,14 L80,10 L90,12 L100,8 L100,36 L0,36 Z',
    line: 'M0,18 L10,20 L20,16 L30,18 L40,14 L50,16 L60,12 L70,14 L80,10 L90,12 L100,8',
  },
  incidents: {
    color: '#f87171',
    fill: 'rgba(248,113,113,0.16)',
    area: 'M0,28 L10,26 L20,29 L30,22 L40,25 L50,18 L60,21 L70,15 L80,19 L90,10 L100,14 L100,36 L0,36 Z',
    line: 'M0,28 L10,26 L20,29 L30,22 L40,25 L50,18 L60,21 L70,15 L80,19 L90,10 L100,14',
  },
};

function MetricSparkline({ sparkline }: { sparkline: Sparkline }) {
  return (
    <svg className="metric-sparkline" viewBox="0 0 100 36" preserveAspectRatio="none">
      {sparkline.gradientId && (
        <defs>
          <linearGradient id={sparkline.gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={sparkline.color} stopOpacity="0.4" />
            <stop offset="100%" stopColor={sparkline.color} stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      <path
        d={sparkline.area}
        fill={sparkline.gradientId ? `url(#${sparkline.gradientId})` : sparkline.fill}
      />
      <path d={sparkline.line} stroke={sparkline.color} strokeWidth="1.5" fill="none" />
    </svg>
  );
}

export default function AdminDashboardView({
  summary,
  summaryLoading,
  summaryError,
  nodes,
  nodesLoading,
  nodesError,
  days,
  onDaysChange,
  onMetricClick,
  onRefreshNodes,
  onRecentEventClick,
  onChartPoint,
}: Props) {
  const totals = summary?.totals;
  const metrics: MetricCardConfig[] = [
    {
      metric: 'packages',
      id: 'metricPackages',
      label: 'Total Paquetes',
      value: totals?.packages ?? 0,
      icon: 'packages',
      iconClass: 'packages',
      valueClass: 'packages',
      trend: 'Histórico',
      trendClass: 'neutral',
      sparkline: SPARKLINES.packages,
    },
    {
      metric: 'routes',
      id: 'metricRoutes',
      label: 'Total Rutas',
      value: totals?.routes ?? 0,
      icon: 'routes',
      iconClass: 'routes',
      valueClass: 'routes',
      trend: 'Histórico',
      trendClass: 'neutral',
      sparkline: SPARKLINES.routes,
    },
    {
      metric: 'transactions',
      id: 'metricTransactions',
      label: 'Transacciones del período',
      value: totals?.transactions_period ?? 0,
      icon: 'transactions',
      iconClass: 'transactions',
      valueClass: 'transactions',
      trend: `Últimos ${days} días`,
      trendClass: 'neutral',
      trendId: 'metricTransactionsTrend',
      sparkline: SPARKLINES.transactions,
    },
    {
      metric: 'block',
      id: 'metricBlock',
      label: 'Nodos de Red',
      value: totals?.nodes ?? 0,
      icon: 'block',
      iconClass: 'block',
      valueClass: 'block',
      trend: 'Red activa',
      trendClass: 'stable',
      sparkline: SPARKLINES.block,
    },
    {
      metric: 'incidents',
      id: 'metricIncidents',
      label: 'Incidentes registrados',
      value: totals?.incidents ?? 0,
      icon: 'warning',
      iconClass: 'incidents',
      valueClass: 'incidents',
      trend: 'Histórico',
      trendClass: 'neutral',
      sparkline: SPARKLINES.incidents,
    },
  ];

  const nodesSubtitle = summary
    ? `${formatNumber(summary.totals.nodes)} nodos · ${formatNumber(summary.totals.active_nodes)} activos`
    : 'Nodos registrados en la red';
  const recentEvents = summary?.recent_events ?? [];
  const emptyStateStyle = { padding: '24px', textAlign: 'center' as const, color: 'var(--text-muted)' };

  return (
    <>
      <section className="metrics-section">
        <div className="metrics-grid">
          {metrics.map(metric => (
            <div
              className="metric-card"
              data-metric={metric.metric}
              key={metric.metric}
              onClick={() => onMetricClick(metric.metric)}
            >
              <div className="metric-header">
                <div className={`metric-icon ${metric.iconClass}`}>
                  <PanelAdminIcon name={metric.icon} />
                </div>
                <span className={`metric-trend ${metric.trendClass}`} id={metric.trendId}>
                  {metric.trend}
                </span>
              </div>
              <div className={`metric-value ${metric.valueClass}`} id={metric.id}>{formatNumber(metric.value)}</div>
              <div className="metric-label">{metric.label}</div>
              <MetricSparkline sparkline={metric.sparkline} />
            </div>
          ))}
        </div>
      </section>

      <section className="chart-section">
        <div className="glass-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">📈</span>
                <span id="chartTitle">Actividad — Últimos {days} días</span>
              </div>
              <div className="card-subtitle">Paquetes, transacciones y entregas por día</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {RANGE_OPTIONS.map(option => (
                <button
                  className="btn btn-ghost"
                  key={option.value}
                  data-range={option.value}
                  type="button"
                  style={{
                    padding: '6px 10px',
                    fontSize: '0.72rem',
                    background: days === option.days ? 'rgba(99, 102, 241, 0.15)' : undefined,
                    borderColor: days === option.days ? 'rgba(99, 102, 241, 0.4)' : undefined,
                    color: days === option.days ? '#818cf8' : undefined,
                  }}
                  onClick={() => onDaysChange(option.days)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="chart-container">
            <AdminSummaryChart series={summary?.series ?? []} onPointClick={onChartPoint} />
          </div>

          <div className="chart-legend">
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#818cf8' }} />
              <span>Paquetes</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#22d3ee' }} />
              <span>Transacciones</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#a78bfa' }} />
              <span>Entregas</span>
            </div>
          </div>
        </div>
      </section>

      <section className="nodes-section">
        <div className="glass-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">⛓️</span>
                <span>Estado de Nodos</span>
              </div>
              <div className="card-subtitle" id="nodesSubtitle">{nodesSubtitle}</div>
            </div>
            <button
              className="btn btn-ghost"
              id="refreshNodesBtn"
              type="button"
              style={{ padding: '6px 12px', fontSize: '0.78rem' }}
              onClick={onRefreshNodes}
            >
              <PanelAdminIcon name="refresh" style={{ width: 14, height: 14 }} />
              <span>Refrescar</span>
            </button>
          </div>

          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nodo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>ID de nodo</th>
                </tr>
              </thead>
              <tbody id="nodesTableBody">
                {nodesError && !nodes.length ? (
                  <AdminEmptyRow colSpan={4}>{nodesError}</AdminEmptyRow>
                ) : nodesLoading && !nodes.length ? (
                  <AdminEmptyRow colSpan={4}>Cargando nodos...</AdminEmptyRow>
                ) : !nodes.length ? (
                  <AdminEmptyRow colSpan={4}>Sin nodos registrados</AdminEmptyRow>
                ) : nodes.slice(0, 5).map(node => (
                  <tr key={node.id}>
                    <td>
                      <div className="node-name-cell">
                        <div className={`node-icon ${roleClass(node.role)}`}>{roleIcon(node.role)}</div>
                        <div>
                          <div className="node-name-text">{node.name}</div>
                          <div className="admin-muted">{node.email}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className="admin-role">{roleLabel(node.role)}</span></td>
                    <td><AdminActivePill active={node.is_active} /></td>
                    <td><span className="admin-mono admin-node-id" title={node.bc_node_id}>{node.bc_node_id}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="alerts-section">
        <div className="glass-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">🕘</span>
                <span>Actividad reciente</span>
              </div>
              <div className="card-subtitle">Últimos eventos registrados en event_store</div>
            </div>
            <span className="metric-trend neutral" id="recentEventsCount">
              {summary ? `${formatNumber(recentEvents.length)} eventos` : '0 eventos'}
            </span>
          </div>

          <div className="alerts-list" id="recentEventsList">
            {summaryError && !summary ? (
              <div className="empty-row" style={emptyStateStyle}>{summaryError}</div>
            ) : summaryLoading && !summary ? (
              <div className="empty-row" style={emptyStateStyle}>Cargando actividad...</div>
            ) : recentEvents.length === 0 ? (
              <div className="empty-row" style={emptyStateStyle}>Sin eventos registrados</div>
            ) : recentEvents.map(event => (
              <div
                className={`alert-item ${event.event_type === 'UserRegistered' ? 'info' : 'warning'}`}
                data-event-id={event.id}
                key={event.id}
                onClick={onRecentEventClick}
              >
                <div className="alert-icon">{event.event_type === 'UserRegistered' ? '👤' : '🔗'}</div>
                <div className="alert-content">
                  <div className="alert-title">{event.event_type}</div>
                  <div className="alert-desc">
                    {event.actor_name || event.actor_id} · {event.aggregate_type} · {formatDateTime(event.occurred_at)}
                  </div>
                </div>
                <span className="admin-muted">v{formatNumber(event.version)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
