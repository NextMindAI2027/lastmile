import { useState } from 'react';
import type { AdminSeriesPoint } from '../../../services/auth';
import { formatNumber } from '../utils/paneladmin.helpers';

type Props = {
  series: AdminSeriesPoint[];
  onPointClick: (message: string) => void;
};

const WIDTH = 700;
const HEIGHT = 260;
const PADDING = { top: 20, right: 20, bottom: 40, left: 40 };
const CHART_WIDTH = WIDTH - PADDING.left - PADDING.right;
const CHART_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;
const CHART_BOTTOM = PADDING.top + CHART_HEIGHT;

type SeriesConfig = {
  key: string;
  label: string;
  unit: string;
  color: string;
  fillId: string;
  values: number[];
};

const SERIES_STYLE = {
  packages: { label: 'Paquetes', unit: 'paquetes', color: '#818cf8', fillId: 'adminChartGrad1' },
  transactions: { label: 'Transacciones', unit: 'eventos', color: '#22d3ee', fillId: 'adminChartGrad2' },
  deliveries: { label: 'Entregas', unit: 'entregas', color: '#a78bfa', fillId: 'adminChartGrad3' },
} as const;

function xFor(index: number, length: number): number {
  return PADDING.left + (CHART_WIDTH / Math.max(1, length - 1)) * index;
}

function yFor(value: number, maxValue: number): number {
  return PADDING.top + CHART_HEIGHT - (value / maxValue) * CHART_HEIGHT;
}

function formatDateLabel(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value.slice(5);
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}

export default function AdminSummaryChart({ series, onPointClick }: Props) {
  const [hoveredPoint, setHoveredPoint] = useState<string | null>(null);

  const points = series;
  const packagesData = points.map(point => point.packages);
  const transactionsData = points.map(point => point.transactions);
  const deliveriesData = points.map(point => point.deliveries);
  const maxValue = Math.max(1, ...packagesData, ...transactionsData, ...deliveriesData) * 1.15;
  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  const seriesConfigs: SeriesConfig[] = [
    { key: 'deliveries', ...SERIES_STYLE.deliveries, values: deliveriesData },
    { key: 'transactions', ...SERIES_STYLE.transactions, values: transactionsData },
    { key: 'packages', ...SERIES_STYLE.packages, values: packagesData },
  ];

  return (
    <svg
      className="chart-svg"
      id="chartSvg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
    >
      {points.length > 0 && (
        <>
          {Array.from({ length: 5 }, (_, index) => {
            const y = PADDING.top + (CHART_HEIGHT / 4) * index;
            const label = Math.round(maxValue - (maxValue / 4) * index);
            return (
              <g key={`grid-${index}`}>
                <line
                  x1={PADDING.left}
                  x2={WIDTH - PADDING.right}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3,3"
                />
                <text
                  x={PADDING.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="SF Mono, Monaco, monospace"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {points.map((point, index) => {
            if (index % labelStep !== 0 && index !== points.length - 1) return null;
            return (
              <text
                key={`label-${point.date}-${index}`}
                x={xFor(index, points.length)}
                y={HEIGHT - 12}
                textAnchor="middle"
                fill="#64748b"
                fontSize="10"
                fontWeight="600"
              >
                {formatDateLabel(point.date)}
              </text>
            );
          })}

          <defs>
            {[SERIES_STYLE.packages, SERIES_STYLE.transactions, SERIES_STYLE.deliveries].map(item => (
              <linearGradient key={item.fillId} id={item.fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={item.color} stopOpacity="0.3" />
                <stop offset="100%" stopColor={item.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          {seriesConfigs.map(config => {
            const coordinates = config.values.map((value, index) => {
              const x = xFor(index, config.values.length);
              const y = yFor(value, maxValue);
              return `${x},${y}`;
            });
            const areaPath = `M${PADDING.left},${CHART_BOTTOM} L${coordinates.join(' L')} L${PADDING.left + CHART_WIDTH},${CHART_BOTTOM} Z`;
            const linePath = `M${coordinates.join(' L')}`;

            return (
              <g key={config.key}>
                <path d={areaPath} fill={`url(#${config.fillId})`} />
                <path
                  d={linePath}
                  stroke={config.color}
                  strokeWidth="2.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {config.values.map((value, index) => {
                  const pointKey = `${config.key}-${index}`;
                  const isHovered = hoveredPoint === pointKey;
                  return (
                    <circle
                      key={pointKey}
                      cx={xFor(index, config.values.length)}
                      cy={yFor(value, maxValue)}
                      r={isHovered ? 5.5 : 3.5}
                      fill="#0a0e27"
                      stroke={config.color}
                      strokeWidth="2"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredPoint(pointKey)}
                      onMouseLeave={() => setHoveredPoint(null)}
                      onClick={() => onPointClick(`${config.label} · ${points[index].date}: ${formatNumber(value)} ${config.unit}`)}
                    />
                  );
                })}
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}
