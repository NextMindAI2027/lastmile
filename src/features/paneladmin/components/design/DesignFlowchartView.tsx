import { useEffect, useMemo, useRef, useState, type ReactNode, type SVGProps } from 'react';
import { createPortal } from 'react-dom';
import DesignFormPreview from './DesignFormPreview';
import {
  FLOW_COL_COLORS,
  FLOW_COL_X,
  FLOW_CONNECTIONS,
  FLOW_HEIGHT,
  FLOW_LEGEND,
  FLOW_NODES,
  FLOW_WIDTH,
  type FlowActor,
  type FlowNode,
  type FlowNodeType,
} from './design.data';
import './design.css';

const NODE_W = 200;
const NODE_H = 52;
const CORNER_R = 12;

type OrderedGroup = {
  key: string;
  kind: 'node' | 'conn';
  step: number;
  fromId?: number;
  toId?: number;
  type?: 'down' | 'cross';
};

const FLOW_MARKER_COLORS: Record<string, string> = {
  cyan: '#00d2ff',
  orange: '#ff9100',
  red: '#ff5252',
  purple: '#7b2ff7',
  gold: '#ffd740',
};

const FLOW_GRADIENTS = [
  { id: 'df-grad-remitente', c1: '#00d2ff', c2: '#006880' },
  { id: 'df-grad-transportista', c1: '#ff9100', c2: '#8a4f00' },
  { id: 'df-grad-receptor', c1: '#ff5252', c2: '#8a2020' },
  { id: 'df-grad-qr', c1: '#ffd740', c2: '#b8960a' },
  { id: 'df-grad-start', c1: '#7b2ff7', c2: '#4a1a9e' },
  { id: 'df-grad-end', c1: '#00e676', c2: '#008040' },
];

const QR_CELLS = [
  [0, 0], [1, 0], [2, 0], [4, 0],
  [0, 1], [2, 1], [3, 1],
  [0, 2], [1, 2], [2, 2], [4, 2],
  [1, 3], [3, 3], [4, 3],
  [0, 4], [2, 4], [3, 4], [4, 4],
];

function getNodeGradient(type: FlowNodeType, actor: FlowActor, idPrefix = 'df'): string {
  if (type === 'start') return `url(#${idPrefix}-grad-start)`;
  if (type === 'end') return `url(#${idPrefix}-grad-end)`;
  if (type === 'qr') return `url(#${idPrefix}-grad-qr)`;
  return `url(#${idPrefix}-grad-${actor})`;
}

function getNodeStroke(type: FlowNodeType, actor: FlowActor): string {
  if (type === 'start') return '#7b2ff7';
  if (type === 'end') return '#00e676';
  if (type === 'qr') return '#ffd740';
  return FLOW_COL_COLORS[actor].main;
}

function getArrowColor(node: FlowNode): string {
  if (node.type === 'qr') return 'gold';
  if (node.actor === 'remitente') return 'cyan';
  if (node.actor === 'transportista') return 'orange';
  return 'red';
}

function getTextColor(type: FlowNodeType): string {
  return type === 'qr' ? '#1a1200' : '#fff';
}

function nodeCenterY(node: FlowNode): number {
  return node.y + NODE_H / 2;
}

const ORDERED_GROUPS: OrderedGroup[] = (() => {
  const groups: OrderedGroup[] = [];
  for (let step = 1; step <= FLOW_NODES.length; step += 1) {
    groups.push({ key: `node-${step}`, kind: 'node', step });
    const connection = FLOW_CONNECTIONS.find(([fromId]) => fromId === step);
    if (connection) {
      const [fromId, toId, type] = connection;
      groups.push({ key: `conn-${fromId}-${toId}`, kind: 'conn', step, fromId, toId, type });
    }
  }
  return groups;
})();

function FlowNodeShape({
  node,
  groupProps,
  visible,
  active,
  idPrefix,
}: {
  node: FlowNode;
  groupProps: SVGProps<SVGGElement>;
  visible: boolean;
  active: boolean;
  idPrefix: string;
}) {
  const x = FLOW_COL_X[node.actor] - NODE_W / 2;
  const y = node.y;
  let rx = CORNER_R;
  if (node.type === 'start' || node.type === 'end') rx = NODE_H / 2;
  const stroke = getNodeStroke(node.type, node.actor);
  const qrX = x + 10;
  const qrY = y + (NODE_H - 16) / 2;
  const circleX = x + 20;
  const circleY = nodeCenterY(node);
  const textX = node.type === 'qr' ? x + 34 : x + 40;

  return (
    <g
      {...groupProps}
      className={`design-flow-group design-flow-node${visible ? ' is-visible' : ''}${active ? ' is-active' : ''}`}
      data-step={node.id}
    >
      <rect x={x + 3} y={y + 3} width={NODE_W} height={NODE_H} rx={CORNER_R} fill="rgba(0,0,0,0.3)" />
      <rect
        x={x}
        y={y}
        width={NODE_W}
        height={NODE_H}
        rx={rx}
        fill={getNodeGradient(node.type, node.actor, idPrefix)}
        stroke={stroke}
        strokeWidth={1.5}
      />

      {node.type === 'qr' && (
        <g>
          <rect
            x={qrX}
            y={qrY}
            width={16}
            height={16}
            rx={2}
            fill="rgba(0,0,0,0.3)"
            stroke="#1a1200"
            strokeWidth={0.5}
          />
          {QR_CELLS.map(([cx, cy], index) => (
            <rect
              key={index}
              x={qrX + cx * 3.2}
              y={qrY + cy * 3.2}
              width={2.8}
              height={2.8}
              fill="#1a1200"
              rx={0.3}
            />
          ))}
        </g>
      )}

      {node.type !== 'qr' && (
        <>
          <circle
            cx={circleX}
            cy={circleY}
            r={12}
            fill="rgba(0,0,0,0.3)"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={0.5}
          />
          <text
            x={circleX}
            y={circleY + 4.5}
            textAnchor="middle"
            fill="#fff"
            fontSize={11}
            fontWeight="bold"
          >
            {node.id}
          </text>
        </>
      )}

      <text
        x={textX}
        y={node.y + NODE_H / 2 + 5}
        fill={getTextColor(node.type)}
        fontSize={12.5}
        fontWeight={600}
      >
        {node.label}
      </text>

      {(node.type === 'start' || node.type === 'end') && (
        <text
          x={x + NODE_W - 10}
          y={nodeCenterY(node) + 4}
          textAnchor="end"
          fill="rgba(255,255,255,0.5)"
          fontSize={9}
          fontWeight="bold"
          letterSpacing="1"
        >
          {node.type === 'start' ? 'INICIO' : 'FIN'}
        </text>
      )}
    </g>
  );
}

function FlowConnectionShape({
  fromNode,
  toNode,
  type,
  visible,
  idPrefix,
}: {
  fromNode: FlowNode;
  toNode: FlowNode;
  type: 'down' | 'cross';
  visible: boolean;
  idPrefix: string;
}) {
  const fromX = FLOW_COL_X[fromNode.actor];
  const fromBottomY = fromNode.y + NODE_H;
  const toX = FLOW_COL_X[toNode.actor];
  const toTopY = toNode.y;
  const stroke = getNodeStroke(fromNode.type, fromNode.actor);
  const marker = `url(#${idPrefix}-arrow-${getArrowColor(fromNode)})`;

  return (
    <g className={`design-flow-group design-flow-conn${visible ? ' is-visible' : ''}`}>
      {type === 'down' ? (
        <line
          x1={fromX}
          y1={fromBottomY}
          x2={toX}
          y2={toTopY}
          stroke={stroke}
          strokeWidth={2}
          opacity={0.7}
          markerEnd={marker}
        />
      ) : (
        <>
          <path
            d={`M ${fromX} ${fromBottomY} C ${fromX} ${(fromBottomY + toTopY) / 2}, ${toX} ${(fromBottomY + toTopY) / 2}, ${toX} ${toTopY}`}
            fill="none"
            stroke={stroke}
            strokeWidth={2}
            opacity={0.7}
            strokeDasharray={fromNode.type === 'qr' || toNode.type === 'qr' ? '6,3' : undefined}
            markerEnd={marker}
          />
          {(() => {
            const qrMatch = fromNode.label.match(/QR #\d/) || toNode.label.match(/QR #\d/);
            if (!qrMatch) return null;
            const labelX = (fromX + toX) / 2;
            const labelY = (fromBottomY + toTopY) / 2 - 8;
            return (
              <>
                <rect
                  x={labelX - 22}
                  y={labelY - 9}
                  width={44}
                  height={16}
                  rx={8}
                  fill="rgba(255,215,64,0.15)"
                  stroke="#ffd740"
                  strokeWidth={0.5}
                />
                <text
                  x={labelX}
                  y={labelY + 3}
                  textAnchor="middle"
                  fill="#ffd740"
                  fontSize={8.5}
                  fontWeight="bold"
                >
                  {qrMatch[0]}
                </text>
              </>
            );
          })()}
        </>
      )}
    </g>
  );
}

function FlowDiagram({
  idPrefix,
  visibleKeys,
  playing,
  activeStep,
  onOpenNode,
  onHoverNode,
}: {
  idPrefix: string;
  visibleKeys: Set<string>;
  playing: boolean;
  activeStep: number | null;
  onOpenNode: (node: FlowNode) => void;
  onHoverNode: (node: FlowNode) => void;
}) {
  return (
    <svg
      className="design-svg"
      width={FLOW_WIDTH}
      height={FLOW_HEIGHT}
      viewBox={`0 0 ${FLOW_WIDTH} ${FLOW_HEIGHT}`}
      role="img"
      aria-label="Flujograma del proceso de envío"
    >
      <defs>
        {Object.entries(FLOW_MARKER_COLORS).map(([name, color]) => (
          <marker
            key={name}
            id={`${idPrefix}-arrow-${name}`}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth={8}
            markerHeight={8}
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
          </marker>
        ))}
        {FLOW_GRADIENTS.map(gradient => {
          const gradientId = `${idPrefix}-${gradient.id.replace(/^df-/, '')}`;
          return (
            <linearGradient
              key={gradientId}
              id={gradientId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={gradient.c1} />
              <stop offset="100%" stopColor={gradient.c2} />
            </linearGradient>
          );
        })}
        <filter id={`${idPrefix}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {(['remitente', 'transportista', 'receptor'] as FlowActor[]).map(actor => {
        const x = FLOW_COL_X[actor];
        const color = FLOW_COL_COLORS[actor].main;
        const label = actor.toUpperCase();
        return (
          <g key={actor}>
            <rect
              x={x - 110}
              y={10}
              width={220}
              height={40}
              rx={10}
              fill="rgba(0,0,0,0.4)"
              stroke={color}
              strokeWidth={1.5}
            />
            <text
              x={x}
              y={35}
              textAnchor="middle"
              fill={color}
              fontSize={14}
              fontWeight="bold"
              letterSpacing="1"
            >
              {label}
            </text>
            <line
              x1={x}
              y1={52}
              x2={x}
              y2={1490}
              stroke={color}
              strokeWidth={0.5}
              strokeDasharray="3,6"
              opacity={0.15}
            />
          </g>
        );
      })}

      {FLOW_CONNECTIONS.map(([fromId, toId, type]) => {
        const fromNode = FLOW_NODES.find(node => node.id === fromId);
        const toNode = FLOW_NODES.find(node => node.id === toId);
        if (!fromNode || !toNode) return null;
        return (
          <FlowConnectionShape
            key={`${fromId}-${toId}`}
            fromNode={fromNode}
            toNode={toNode}
            type={type}
            visible={visibleKeys.has(`conn-${fromId}-${toId}`)}
            idPrefix={idPrefix}
          />
        );
      })}

      {FLOW_NODES.map(node => (
        <FlowNodeShape
          key={node.id}
          node={node}
          visible={visibleKeys.has(`node-${node.id}`)}
          active={playing && activeStep === node.id}
          idPrefix={idPrefix}
          groupProps={{
            role: 'button',
            tabIndex: 0,
            'aria-label': `Paso ${node.id}: ${node.label}`,
            onClick: () => onOpenNode(node),
            onMouseEnter: () => onHoverNode(node),
            onKeyDown: event => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onOpenNode(node);
            },
          }}
        />
      ))}

      <text x={940} y={700} textAnchor="end" fill="#6b7280" fontSize={10} opacity={0.7}>
        Haz clic en un paso para ver su formulario asociado
      </text>
    </svg>
  );
}

export default function DesignFlowchartView() {
  const [visibleCount, setVisibleCount] = useState(ORDERED_GROUPS.length);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<'all' | 'play' | 'reset'>('all');
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [info, setInfo] = useState<ReactNode>(
    'Se muestran los 14 pasos del flujograma. Haz clic en un paso para ver su formulario asociado.',
  );
  const [selectedNode, setSelectedNode] = useState<FlowNode | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const indexRef = useRef(0);

  const visibleKeys = useMemo(
    () => new Set(ORDERED_GROUPS.slice(0, visibleCount).map(group => group.key)),
    [visibleCount],
  );

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      const next = ORDERED_GROUPS[indexRef.current];
      if (!next) {
        setPlaying(false);
        setActiveStep(null);
        window.clearInterval(timer);
        return;
      }
      indexRef.current += 1;
      setVisibleCount(indexRef.current);
      if (next.kind === 'node') {
        const node = FLOW_NODES.find(item => item.id === next.step);
        if (node) {
          setActiveStep(node.id);
          setInfo(
            <>
              <span style={{ color: getNodeStroke(node.type, node.actor), fontWeight: 'bold' }}>
                Paso {node.id}:
              </span>
              &nbsp; {node.desc}
            </>,
          );
        }
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (!selectedNode) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedNode(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedNode]);

  useEffect(() => {
    if (!fullscreen || selectedNode) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, selectedNode]);

  const showNodeInfo = (node: FlowNode) => {
    setInfo(
      <>
        <span style={{ color: getNodeStroke(node.type, node.actor), fontWeight: 'bold' }}>
          Paso {node.id}:
        </span>
        &nbsp; {node.desc}
      </>,
    );
  };

  const playAnimation = () => {
    setMode('play');
    setActiveStep(null);
    indexRef.current = 0;
    setVisibleCount(0);
    setPlaying(true);
    setInfo('Animando el flujo paso a paso…');
  };

  const showAll = () => {
    setPlaying(false);
    setMode('all');
    setActiveStep(null);
    setVisibleCount(ORDERED_GROUPS.length);
    setInfo('Mostrando los 14 pasos del flujograma completo del proceso de envío.');
  };

  const resetAnimation = () => {
    setPlaying(false);
    setMode('reset');
    setActiveStep(null);
    setVisibleCount(0);
    setInfo('Presiona "Animar" para ver el flujo paso a paso');
  };

  const openNode = (node: FlowNode) => {
    setPlaying(false);
    showNodeInfo(node);
    setSelectedNode(node);
  };

  const renderControls = (fullscreenMode: boolean) => (
    <div className="design-controls">
      <button
        type="button"
        className={`design-control-btn${mode === 'play' ? ' is-active' : ''}`}
        onClick={playAnimation}
      >
        ▶ Animar
      </button>
      <button
        type="button"
        className={`design-control-btn${mode === 'all' ? ' is-active' : ''}`}
        onClick={showAll}
      >
        ◉ Mostrar todo
      </button>
      <button
        type="button"
        className={`design-control-btn${mode === 'reset' ? ' is-active' : ''}`}
        onClick={resetAnimation}
      >
        ↺ Reiniciar
      </button>
      {fullscreenMode ? (
        <button
          type="button"
          className="design-control-btn is-active design-fullscreen-btn"
          onClick={() => setFullscreen(false)}
          aria-label="Salir de pantalla completa"
        >
          ✕ Salir de pantalla completa
        </button>
      ) : (
        <button
          type="button"
          className="design-control-btn design-fullscreen-btn"
          onClick={() => setFullscreen(true)}
          aria-label="Ver flujograma en pantalla completa"
        >
          ⛶ Pantalla completa
        </button>
      )}
    </div>
  );

  const renderToolbar = (fullscreenMode: boolean) => (
    <div className={`design-toolbar glass-card${fullscreenMode ? ' design-fullscreen-toolbar' : ''}`}>
      <div className="design-toolbar-copy">
        <span className="design-kicker">Flujograma del proceso</span>
        <p>Sistema de envío con verificación blockchain · 14 pasos · 3 actores</p>
      </div>
      {renderControls(fullscreenMode)}
    </div>
  );

  const renderDiagramCard = (fullscreenMode: boolean) => (
    <div className={`design-diagram-card glass-card${fullscreenMode ? ' design-fullscreen-diagram' : ''}`}>
      <div className={`design-diagram-scroll${fullscreenMode ? ' design-fullscreen-scroll' : ''}`}>
        <FlowDiagram
          idPrefix={fullscreenMode ? 'dffs' : 'df'}
          visibleKeys={visibleKeys}
          playing={playing}
          activeStep={activeStep}
          onOpenNode={openNode}
          onHoverNode={showNodeInfo}
        />
      </div>

      <div className="design-step-info" aria-live="polite">
        {info}
      </div>

      <div className="design-legend">
        {FLOW_LEGEND.map(item => (
          <div className="design-legend-item" key={item.label}>
            <span className="design-legend-swatch" style={{ background: item.swatch }} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="design-view design-flow-view">
      {renderToolbar(false)}
      {renderDiagramCard(false)}

      {fullscreen && createPortal(
        <div
          className="design-fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Flujograma en pantalla completa"
        >
          <div className="design-fullscreen-shell">
            {renderToolbar(true)}
            {renderDiagramCard(true)}
          </div>
        </div>,
        document.body,
      )}

      {selectedNode && createPortal(
        <div
          className="design-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Paso ${selectedNode.id}: ${selectedNode.label}`}
          onMouseDown={event => {
            if (event.target === event.currentTarget) setSelectedNode(null);
          }}
        >
          <section className="design-modal">
            <header className="design-modal-header">
              <div className="design-modal-heading">
                <span
                  className="design-modal-step"
                  style={{
                    color: getNodeStroke(selectedNode.type, selectedNode.actor),
                    borderColor: getNodeStroke(selectedNode.type, selectedNode.actor),
                  }}
                >
                  Paso {selectedNode.id}
                </span>
                <div>
                  <h2>{selectedNode.label}</h2>
                  <p>
                    <span className="design-actor-pill">{selectedNode.actor}</span>
                    {selectedNode.desc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="design-modal-close"
                onClick={() => setSelectedNode(null)}
                aria-label="Cerrar"
              >
                ×
              </button>
            </header>
            <div className="design-modal-body">
              <DesignFormPreview node={selectedNode} />
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
