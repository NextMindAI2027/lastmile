import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { copyText } from '../../../../shared/qr/client';
import {
  SEQUENCE_ACTORS,
  SEQUENCE_HEIGHT,
  SEQUENCE_LEGEND,
  SEQUENCE_MESSAGES,
  SEQUENCE_START_Y,
  SEQUENCE_STEP_H,
  SEQUENCE_WIDTH,
  type SequenceMessage,
} from './design.data';
import './design.css';

const LIFELINE_END = SEQUENCE_START_Y + SEQUENCE_MESSAGES.length * SEQUENCE_STEP_H + 30;
const SEQUENCE_COLORS = ['#00d2ff', '#7b2ff7', '#00e676', '#ff9100', '#ff5252'];

const pad = (value: number) => String(value).padStart(2, '0');

const ACTIVATION_BARS = [
  { y: SEQUENCE_START_Y, h: 2 * SEQUENCE_STEP_H },
  { y: SEQUENCE_START_Y + 4 * SEQUENCE_STEP_H, h: 5 * SEQUENCE_STEP_H },
  { y: SEQUENCE_START_Y + 10 * SEQUENCE_STEP_H, h: 5 * SEQUENCE_STEP_H },
  { y: SEQUENCE_START_Y + 16 * SEQUENCE_STEP_H, h: 11 * SEQUENCE_STEP_H },
];

function markerId(color: string): string {
  return `ds-arrow-${color.replace('#', '')}`;
}

function SequenceMessageShape({
  message,
  index,
  visible,
  selected,
  onSelect,
  onHover,
}: {
  message: SequenceMessage;
  index: number;
  visible: boolean;
  selected: boolean;
  onSelect: () => void;
  onHover: () => void;
}) {
  const fromX = SEQUENCE_ACTORS[message.from].x;
  const toX = SEQUENCE_ACTORS[message.to].x;
  const y = SEQUENCE_START_Y + index * SEQUENCE_STEP_H;
  const isDashed = message.type === 'dashed';
  const isSelf = message.from === message.to;
  const color = message.color;

  return (
    <g
      className={`design-seq-group${visible ? ' is-visible' : ''}${selected ? ' is-selected' : ''}`}
      data-step={message.step}
      role="button"
      tabIndex={0}
      aria-label={`Paso ${message.step}: ${message.label}`}
      onClick={onSelect}
      onMouseEnter={onHover}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect();
      }}
    >
      {isSelf ? (
        <>
          <path
            d={`M ${fromX} ${y} L ${fromX + 40} ${y} L ${fromX + 40} ${y + 20} L ${fromX + 5} ${y + 20}`}
            fill="none"
            stroke={color}
            strokeWidth={1.8}
            strokeDasharray={isDashed ? '5,3' : undefined}
            markerEnd={`url(#${markerId(color)})`}
          />
          <rect
            x={fromX + 46}
            y={y - 10}
            width={message.label.length * 7 + 16}
            height={20}
            rx={4}
            fill="rgba(0,0,0,0.7)"
            stroke={color}
            strokeWidth={0.5}
          />
          <text x={fromX + 54} y={y + 4} fill={color} fontSize={10.5} fontWeight={500}>
            {message.step}. {message.label}
          </text>
        </>
      ) : (
        <>
          {(() => {
            const goingRight = toX > fromX;
            const arrowStartX = fromX + (goingRight ? 4 : -4);
            const arrowEndX = toX + (goingRight ? -4 : 4);
            const midX = (fromX + toX) / 2;
            const labelWidth = message.label.length * 7 + 30;
            return (
              <>
                <line
                  x1={arrowStartX}
                  y1={y}
                  x2={arrowEndX}
                  y2={y}
                  stroke={color}
                  strokeWidth={selected ? 2.8 : 1.8}
                  strokeDasharray={isDashed ? '5,3' : undefined}
                  markerEnd={`url(#${markerId(color)})`}
                />
                <rect
                  x={midX - labelWidth / 2}
                  y={y - 18}
                  width={labelWidth}
                  height={18}
                  rx={4}
                  fill={selected ? 'rgba(99,102,241,0.35)' : 'rgba(0,0,0,0.75)'}
                  stroke={selected ? '#fff' : color}
                  strokeWidth={selected ? 1.2 : 0.5}
                />
                <text
                  x={midX}
                  y={y - 5}
                  textAnchor="middle"
                  fill={color}
                  fontSize={10.5}
                  fontWeight={selected ? 700 : 500}
                >
                  {message.step}. {message.label}
                </text>
              </>
            );
          })()}
        </>
      )}
    </g>
  );
}

export default function DesignSequenceView() {
  const [visibleCount, setVisibleCount] = useState(SEQUENCE_MESSAGES.length);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<'all' | 'play' | 'reset'>('all');
  const [info, setInfo] = useState<ReactNode>(
    'Se muestran los 28 pasos del diagrama de secuencia. Haz clic en un paso para ver el código de la función.',
  );
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const indexRef = useRef(0);
  const codeCardRef = useRef<HTMLDivElement>(null);

  const selectedMessage = useMemo(
    () => SEQUENCE_MESSAGES.find(message => message.step === selectedStep) ?? null,
    [selectedStep],
  );

  useEffect(() => {
    if (selectedStep === null) return;
    codeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedStep]);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      const next = SEQUENCE_MESSAGES[indexRef.current];
      if (!next) {
        setPlaying(false);
        window.clearInterval(timer);
        return;
      }
      indexRef.current += 1;
      setVisibleCount(indexRef.current);
      setInfo(
        <>
          <span style={{ color: next.color, fontWeight: 'bold' }}>Paso {next.step}:</span>
          &nbsp; {next.desc}
        </>,
      );
    }, 450);
    return () => window.clearInterval(timer);
  }, [playing]);

  const showMessageInfo = (message: SequenceMessage) => {
    setInfo(
      <>
        <span style={{ color: message.color, fontWeight: 'bold' }}>Paso {message.step}:</span>
        &nbsp; {message.desc}
      </>,
    );
  };

  const playAnimation = () => {
    setMode('play');
    indexRef.current = 0;
    setVisibleCount(0);
    setPlaying(true);
    setSelectedStep(null);
    setInfo('Animando el flujo paso a paso…');
  };

  const showAll = () => {
    setPlaying(false);
    setMode('all');
    setVisibleCount(SEQUENCE_MESSAGES.length);
    setInfo('Mostrando los 28 pasos del diagrama de secuencia completo.');
  };

  const resetAnimation = () => {
    setPlaying(false);
    setMode('reset');
    setVisibleCount(0);
    setInfo('Presiona "Animar" para ver el flujo paso a paso');
  };

  const selectMessage = (message: SequenceMessage) => {
    setSelectedStep(message.step);
    setCopied(false);
    showMessageInfo(message);
  };

  const copySnippet = async () => {
    if (!selectedMessage) return;
    const ok = await copyText(selectedMessage.code.snippet);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  };

  const codeLines = selectedMessage ? selectedMessage.code.snippet.split('\n') : [];

  return (
    <div className="design-view design-seq-view">
      <div className="design-toolbar glass-card">
        <div className="design-toolbar-copy">
          <span className="design-kicker">Diagrama de secuencia</span>
          <p>28 interacciones · 5 participantes · clic para inspeccionar el código de la función</p>
        </div>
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
        </div>
      </div>

      <div className="design-diagram-card glass-card">
        <div className="design-diagram-scroll">
          <svg
            className="design-svg"
            width={SEQUENCE_WIDTH}
            height={SEQUENCE_HEIGHT}
            viewBox={`0 0 ${SEQUENCE_WIDTH} ${SEQUENCE_HEIGHT}`}
            role="img"
            aria-label="Diagrama de secuencia del proceso de envío"
          >
            <defs>
              {SEQUENCE_COLORS.map(color => (
                <marker
                  key={color}
                  id={markerId(color)}
                  viewBox="0 0 10 10"
                  refX={9}
                  refY={5}
                  markerWidth={7}
                  markerHeight={7}
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
                </marker>
              ))}
              <filter id="ds-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {SEQUENCE_ACTORS.map(actor => (
              <g key={actor.name} className="design-seq-actor">
                <line
                  x1={actor.x}
                  y1={59}
                  x2={actor.x}
                  y2={LIFELINE_END + 10}
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth={1.5}
                  strokeDasharray="6,4"
                />
                <rect
                  x={actor.x - 65}
                  y={15}
                  width={130}
                  height={44}
                  rx={10}
                  fill="rgba(0,0,0,0.5)"
                  stroke={actor.color}
                  strokeWidth={2}
                />
                <text
                  x={actor.x}
                  y={42}
                  textAnchor="middle"
                  fill={actor.color}
                  fontSize={13}
                  fontWeight="bold"
                >
                  {actor.name}
                </text>
                <rect
                  x={actor.x - 65}
                  y={LIFELINE_END + 10}
                  width={130}
                  height={44}
                  rx={10}
                  fill="rgba(0,0,0,0.5)"
                  stroke={actor.color}
                  strokeWidth={2}
                />
                <text
                  x={actor.x}
                  y={LIFELINE_END + 37}
                  textAnchor="middle"
                  fill={actor.color}
                  fontSize={13}
                  fontWeight="bold"
                >
                  {actor.name}
                </text>
              </g>
            ))}

            {ACTIVATION_BARS.map((bar, index) => (
              <rect
                key={index}
                x={SEQUENCE_ACTORS[1].x - 5}
                y={bar.y}
                width={10}
                height={bar.h}
                rx={2}
                fill="rgba(123,47,247,0.15)"
                stroke="rgba(123,47,247,0.3)"
                strokeWidth={1}
              />
            ))}

            {SEQUENCE_MESSAGES.map((message, index) => (
              <SequenceMessageShape
                key={message.step}
                message={message}
                index={index}
                visible={index < visibleCount}
                selected={selectedStep === message.step}
                onSelect={() => selectMessage(message)}
                onHover={() => showMessageInfo(message)}
              />
            ))}

            <text x={1080} y={20} textAnchor="end" fill="#6b7280" fontSize={10} opacity={0.7}>
              Haz clic en una interacción para ver la sección de código
            </text>
          </svg>
        </div>

        <div className="design-step-info" aria-live="polite">
          {info}
        </div>

        <div className="design-legend">
          {SEQUENCE_LEGEND.map(item => (
            <div className="design-legend-item" key={item.label}>
              <span className="design-legend-bar" style={{ background: item.color }} />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card design-code-card" ref={codeCardRef}>
        <div className="design-code-head">
          <div>
            <span className="design-kicker">Código de la función</span>
            {selectedMessage ? (
              <>
                <h3>
                  <span className="design-code-step" style={{ color: selectedMessage.color }}>
                    Paso {selectedMessage.step}
                  </span>
                  {selectedMessage.code.functionName}
                </h3>
                <p>
                  <code>{selectedMessage.code.file}</code>
                  <span className={`design-lang-pill lang-${selectedMessage.code.language}`}>
                    {selectedMessage.code.language === 'python' ? 'Python' : 'TypeScript'}
                  </span>
                </p>
              </>
            ) : (
              <>
                <h3>Selecciona una interacción del diagrama</h3>
                <p>Haz clic en cualquier paso para ver la función que lo implementa.</p>
              </>
            )}
          </div>
          {selectedMessage && (
            <button type="button" className="btn btn-ghost design-code-copy" onClick={() => void copySnippet()}>
              {copied ? '✓ Copiado' : 'Copiar código'}
            </button>
          )}
        </div>

        {selectedMessage ? (
          <div className="design-code-block" role="region" aria-label="Código de la función seleccionada">
            <div className="design-code-gutter" aria-hidden="true">
              {codeLines.map((_, index) => (
                <span key={index}>{pad(index + 1)}</span>
              ))}
            </div>
            <pre>
              <code>{selectedMessage.code.snippet}</code>
            </pre>
          </div>
        ) : (
          <div className="design-code-empty">
            <span aria-hidden="true">⌨️</span>
            <p>El código de la función correspondiente aparecerá aquí al hacer clic en un paso.</p>
          </div>
        )}
      </div>
    </div>
  );
}
