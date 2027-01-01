import { useState } from 'react';
import DesignArchIcon from './designIcons';
import {
  ARCH_COMPONENT_INFO,
  ARCH_COMPONENTS,
  ARCH_CONNECTIONS,
  ARCH_HEIGHT,
  ARCH_LAYERS,
  ARCH_LEGEND,
  ARCH_WIDTH,
  ARCH_FRONTEND_Y,
  type ArchConnection,
  type ArchComponent,
} from './design.data';
import './design.css';

const ARCH_MARKERS = [
  { id: 'da-arrow-cyan', color: '#00d2ff' },
  { id: 'da-arrow-purple', color: '#7b2ff7' },
  { id: 'da-arrow-green', color: '#00e676' },
  { id: 'da-arrow-gold', color: '#ffd740' },
];

const ARCH_GRADIENTS = [
  { id: 'da-grad-frontend', c1: '#00d2ff', c2: '#006880' },
  { id: 'da-grad-backend', c1: '#7b2ff7', c2: '#4a1a9e' },
  { id: 'da-grad-blockchain', c1: '#00e676', c2: '#008040' },
  { id: 'da-grad-database', c1: '#ff9100', c2: '#8a4f00' },
  { id: 'da-grad-component', c1: '#2a2a4a', c2: '#1a1a2e' },
];

function markerId(color: string): string {
  if (color === '#00d2ff') return 'da-arrow-cyan';
  if (color === '#7b2ff7') return 'da-arrow-purple';
  if (color === '#00e676') return 'da-arrow-green';
  return 'da-arrow-gold';
}

function ArchConnectionShape({ connection, delay }: { connection: ArchConnection; delay: number }) {
  return (
    <g className="design-arch-layer-group" style={{ animationDelay: `${delay}s` }}>
      <line
        x1={connection.x1}
        y1={connection.y1}
        x2={connection.x2}
        y2={connection.y2}
        stroke={connection.color}
        strokeWidth={2}
        strokeDasharray={connection.dashed ? '6,3' : undefined}
        markerEnd={`url(#${markerId(connection.color)})`}
        opacity={0.6}
        className="design-arch-flow-line"
      />
      <circle
        cx={connection.x1}
        cy={connection.y1}
        r={3}
        fill={connection.color}
        className="design-arch-pulse-dot"
      />
    </g>
  );
}

function ArchComponentShape({
  component,
  selected,
  onSelect,
  onHover,
}: {
  component: ArchComponent;
  selected: boolean;
  onSelect: () => void;
  onHover: () => void;
}) {
  const { x, y, w, h, strokeColor, icon } = component;
  return (
    <g
      className={`design-arch-component${selected ? ' is-selected' : ''}`}
      data-id={component.id}
      role="button"
      tabIndex={0}
      aria-label={`${component.label}: ${ARCH_COMPONENT_INFO[component.id]?.desc ?? ''}`}
      onClick={onSelect}
      onMouseEnter={onHover}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect();
      }}
    >
      <rect x={x + 3} y={y + 3} width={w} height={h} rx={10} fill="rgba(0,0,0,0.4)" />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        fill={`url(#${component.gradient === 'grad-component' ? 'da-grad-component' : component.gradient})`}
        stroke={strokeColor}
        strokeWidth={1.5}
      />
      <DesignArchIcon name={icon} color={strokeColor} x={x + 12} y={y + h / 2 - 10} />
      <text
        x={x + 36}
        y={y + h / 2 + 5}
        textAnchor="start"
        fill="#fff"
        fontSize={12}
        fontWeight={600}
      >
        {component.label}
      </text>
    </g>
  );
}

export default function DesignArchitectureView() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [info, setInfo] = useState<{ title: string; desc: string } | null>(null);

  const showComponent = (component: ArchComponent) => {
    const details = ARCH_COMPONENT_INFO[component.id];
    if (details) setInfo(details);
  };

  return (
    <div className="design-view design-arch-view">
      <div className="design-toolbar glass-card">
        <div className="design-toolbar-copy">
          <span className="design-kicker">Diagrama de arquitectura</span>
          <p>Frontend · Backend · Base de datos · Blockchain · 14 componentes</p>
        </div>
        <div className="design-toolbar-hint">
          Pasa el cursor o haz clic sobre un componente para ver su detalle
        </div>
      </div>

      <div className="design-diagram-card glass-card">
        <div className="design-diagram-scroll">
          <svg
            className="design-svg"
            width={ARCH_WIDTH}
            height={ARCH_HEIGHT}
            viewBox={`0 0 ${ARCH_WIDTH} ${ARCH_HEIGHT}`}
            role="img"
            aria-label="Diagrama de arquitectura del sistema"
          >
            <defs>
              {ARCH_GRADIENTS.map(gradient => (
                <linearGradient
                  key={gradient.id}
                  id={gradient.id}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor={gradient.c1} />
                  <stop offset="100%" stopColor={gradient.c2} />
                </linearGradient>
              ))}
              {ARCH_MARKERS.map(marker => (
                <marker
                  key={marker.id}
                  id={marker.id}
                  viewBox="0 0 10 10"
                  refX={9}
                  refY={5}
                  markerWidth={8}
                  markerHeight={8}
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={marker.color} />
                </marker>
              ))}
              <filter id="da-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {ARCH_LAYERS.map((layer, index) => (
              <g
                key={layer.id}
                className="design-arch-layer-group"
                style={{ animationDelay: `${index * 0.2}s` }}
              >
                <rect
                  x={40}
                  y={layer.y}
                  width={920}
                  height={layer.h}
                  rx={16}
                  fill="rgba(0,0,0,0.3)"
                  stroke={layer.color}
                  strokeWidth={2}
                  strokeDasharray="8,4"
                />
                <rect
                  x={60}
                  y={layer.y - 12}
                  width={layer.label.length * 9 + 20}
                  height={24}
                  rx={6}
                  fill={layer.color}
                  opacity={0.2}
                />
                <text
                  x={70}
                  y={layer.y + 4}
                  fill={layer.color}
                  fontSize={13}
                  fontWeight="bold"
                  letterSpacing="0.5"
                >
                  {layer.label}
                </text>
              </g>
            ))}

            <text
              x={500}
              y={ARCH_FRONTEND_Y + 100}
              textAnchor="middle"
              fill="#ffd740"
              fontSize={11}
              fontWeight="bold"
            >
              REST API + WebSocket
            </text>

            {ARCH_CONNECTIONS.map((connection, index) => (
              <ArchConnectionShape
                key={`${connection.x1}-${connection.y1}-${connection.x2}-${connection.y2}`}
                connection={connection}
                delay={index * 0.05}
              />
            ))}

            {ARCH_COMPONENTS.map(component => (
              <ArchComponentShape
                key={component.id}
                component={component}
                selected={selectedId === component.id}
                onHover={() => showComponent(component)}
                onSelect={() => {
                  setSelectedId(component.id);
                  showComponent(component);
                }}
              />
            ))}

            <text
              x={360}
              y={ARCH_COMPONENTS.find(item => item.id === 'smart-contract')!.y + 30}
              textAnchor="middle"
              fill="#00e676"
              fontSize={10}
              fontStyle="italic"
              opacity={0.7}
            >
              ShipmentTracker
            </text>
          </svg>
        </div>

        <div className="design-step-info" aria-live="polite">
          {info ? (
            <>
              <span className="design-info-title">{info.title}:</span>&nbsp; {info.desc}
            </>
          ) : (
            'Pasa el cursor o haz clic sobre los componentes para ver detalles'
          )}
        </div>

        <div className="design-legend">
          {ARCH_LEGEND.map(item => (
            <div className="design-legend-item" key={item.label}>
              <span className="design-legend-swatch" style={{ background: item.swatch }} />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
