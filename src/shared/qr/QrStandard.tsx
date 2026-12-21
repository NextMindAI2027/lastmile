import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { copyText, downloadQrImage } from './client';
import { formatPickupLocation, type PickupLocation } from './payload';
import QrCodeSvg from './QrCodeSvg';
import './qr-standard.css';

export type QrCase =
  | 'pickup'
  | 'delivery'
  | 'return'
  | 'return-delivery'
  | 'group-pickup'
  | 'group-delivery'
  | 'group-return'
  | 'group-return-delivery'
  | 'assignment'
  | 'consultation';

type QrCaseDefinition = {
  title: string;
  icon: string;
  hint: string;
  instructions: string[];
};

/**
 * Contenido único por caso de lectura. Las instrucciones indican quién debe
 * escanear el código y qué transición se produce, tal como ocurre en el flujo
 * real de recogida, entrega o devolución.
 */
export const QR_CASE_DEFINITIONS: Record<QrCase, QrCaseDefinition> = {
  pickup: {
    title: 'Código QR de recogida',
    icon: '📦',
    hint: 'El transportador debe escanear este QR para confirmar la recogida.',
    instructions: [
      'Muestra este QR al transportador cuando llegue a recoger el paquete.',
      'El transportador lo escaneará para confirmar la recogida.',
      'Comparte el código únicamente con el transportador asignado.',
    ],
  },
  delivery: {
    title: 'Código QR de entrega',
    icon: '🚚',
    hint: 'El receptor debe escanear este QR para confirmar la entrega.',
    instructions: [
      'Muestra este QR al receptor del paquete.',
      'El receptor lo escaneará para confirmar la entrega.',
      'No compartas el código antes de entregar el paquete.',
    ],
  },
  return: {
    title: 'Código QR de devolución',
    icon: '↩️',
    hint: 'El transportador debe escanear este QR para aceptar la devolución.',
    instructions: [
      'Muestra este QR al transportador.',
      'El transportador lo escaneará para aceptar la devolución.',
      'El envío pasará a devolución en tránsito.',
    ],
  },
  'return-delivery': {
    title: 'Código QR de entrega de devolución',
    icon: '📬',
    hint: 'El remitente debe escanear este QR para recibir la devolución.',
    instructions: [
      'Muestra este QR al remitente.',
      'El remitente lo escaneará para confirmar la recepción de la devolución.',
      'El envío pasará a devolución recibida.',
    ],
  },
  'group-pickup': {
    title: 'Código QR de recogida grupal',
    icon: '🧾',
    hint: 'El transportador debe escanear este QR para recoger los paquetes de la parada.',
    instructions: [
      'Muestra este QR al transportador de la ruta.',
      'El transportador lo escaneará para recoger los paquetes de la parada.',
      'El código incluye los paquetes seleccionados y las coordenadas de la recogida.',
    ],
  },
  'group-delivery': {
    title: 'Código QR de entrega grupal',
    icon: '📦',
    hint: 'El receptor debe escanear este QR para confirmar la entrega de la parada.',
    instructions: [
      'Muestra este QR al receptor de la parada.',
      'El receptor lo escaneará para confirmar la entrega de todos los paquetes.',
      'Verifica que la parada y los paquetes coincidan antes de compartirlo.',
    ],
  },
  'group-return': {
    title: 'Código QR de devolución grupal',
    icon: '↩️',
    hint: 'El transportador debe escanear este QR para aceptar la devolución de la parada.',
    instructions: [
      'Muestra este QR al transportador de la ruta.',
      'El transportador lo escaneará para aceptar la devolución de la parada.',
      'Los paquetes pasarán a devolución en tránsito.',
    ],
  },
  'group-return-delivery': {
    title: 'Código QR de entrega de devolución grupal',
    icon: '📬',
    hint: 'El remitente debe escanear este QR para recibir la devolución de la parada.',
    instructions: [
      'Muestra este QR al remitente.',
      'El remitente lo escaneará para confirmar la recepción de la devolución.',
      'Los paquetes pasarán a devolución recibida.',
    ],
  },
  assignment: {
    title: 'Código QR de asignación',
    icon: '🤝',
    hint: 'El transportador debe escanear este QR para firmar la asignación.',
    instructions: [
      'Muestra este QR al transportador asignado.',
      'El transportador lo escaneará para firmar la asignación.',
      'La asignación quedará registrada en la cadena de eventos.',
    ],
  },
  consultation: {
    title: 'Código QR de consulta',
    icon: '🔎',
    hint: 'Escanea este QR para consultar el comprobante de la entrega.',
    instructions: [
      'Escanea o comparte este QR para consultar la entrega.',
      'El código abre el detalle del envío con su firma, foto y ubicación.',
      'Conserva el código mientras necesites consultar el comprobante.',
    ],
  },
};

/** Vigencia estándar de los QR; el backend también la valida. */
export const QR_DISPLAY_TTL_SECONDS = 15 * 60;

const pad = (value: number) => String(value).padStart(2, '0');

export function formatQrDateTime(value: string | Date | null | undefined): string {
  if (!value) return 'Sin fecha registrada';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha registrada';
  return date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

function useQrCountdown(generatedAt: string | Date | null | undefined, enabled: boolean): number {
  const resolveRemaining = useCallback(() => {
    if (!enabled) return QR_DISPLAY_TTL_SECONDS;
    const start = generatedAt ? new Date(generatedAt).getTime() : Date.now();
    const reference = Number.isFinite(start) ? start : Date.now();
    const elapsed = Math.floor((Date.now() - reference) / 1000);
    return Math.min(QR_DISPLAY_TTL_SECONDS, Math.max(0, QR_DISPLAY_TTL_SECONDS - elapsed));
  }, [enabled, generatedAt]);

  const [remaining, setRemaining] = useState(resolveRemaining);

  useEffect(() => {
    setRemaining(resolveRemaining());
    if (!enabled) return undefined;
    const timer = window.setInterval(() => setRemaining(resolveRemaining()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled, resolveRemaining]);

  return remaining;
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function QrActionButtons({
  caseType,
  code,
  value,
  hidden = false,
}: {
  caseType: QrCase;
  code?: string | null;
  value: string;
  hidden?: boolean;
}) {
  const [message, setMessage] = useState('');
  const timerRef = useRef<number | undefined>(undefined);
  const definition = QR_CASE_DEFINITIONS[caseType];

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const notify = (next: string) => {
    setMessage(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setMessage(''), 2800);
  };

  const handleDownload = async () => {
    const success = await downloadQrImage(value, `qr-${caseType}-${code || 'codigo'}.png`);
    notify(success ? 'QR descargado correctamente' : 'No se pudo descargar el QR');
  };

  const handleShare = async () => {
    const text = `${definition.title}${code ? ` · ${code}` : ''}\n${value}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: definition.title, text });
        notify('QR compartido');
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        notify('No se pudo compartir el QR');
      }
      return;
    }
    const copied = await copyText(text);
    notify(copied ? 'Contenido copiado para compartir' : 'No se pudo compartir el QR');
  };

  const handleCopy = async () => {
    const copied = await copyText(value);
    notify(copied ? 'Enlace copiado al portapapeles' : 'No se pudo copiar el enlace');
  };

  return (
    <div
      className={`qr-standard-actions${hidden ? ' is-hidden' : ''}`}
      aria-hidden={hidden || undefined}
    >
      <div className="qr-standard-action-row">
        <button
          className="qr-standard-action"
          type="button"
          onClick={() => { void handleDownload(); }}
        >
          <DownloadIcon />
          <span>Descargar</span>
        </button>
        <button
          className="qr-standard-action"
          type="button"
          onClick={() => { void handleShare(); }}
        >
          <ShareIcon />
          <span>Compartir</span>
        </button>
        <button
          className="qr-standard-action"
          type="button"
          onClick={() => { void handleCopy(); }}
        >
          <CopyIcon />
          <span>Copiar enlace</span>
        </button>
      </div>
      {message && (
        <p className="qr-standard-action-feedback" role="status" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}

function QrInstructionsDialog({ caseType, onClose }: { caseType: QrCase; onClose: () => void }) {
  const definition = QR_CASE_DEFINITIONS[caseType];
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className="qr-standard-help-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qrStandardHelpTitle"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="qr-standard-help-modal">
        <header className="qr-standard-help-header">
          <div>
            <h3 id="qrStandardHelpTitle">Instrucciones</h3>
            <p>{definition.title}</p>
          </div>
          <button
            ref={closeRef}
            className="qr-standard-close"
            type="button"
            aria-label="Cerrar instrucciones"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className="qr-standard-help-body">
          <p className="qr-standard-hint">{definition.hint}</p>
          <ol>
            {definition.instructions.map((instruction, index) => (
              <li key={instruction}>
                <span className="qr-standard-instruction-number">{index + 1}</span>
                <span>{instruction}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>,
    document.body,
  );
}

type QrMetaRow = {
  label: string;
  value: string;
  id?: string;
};

export type QrStandardCardProps = {
  caseType: QrCase;
  value: string;
  code?: string | null;
  subtitle?: string | null;
  generatedAt?: string | Date | null;
  location?: PickupLocation | null;
  locationFallback?: string;
  locationId?: string;
  generatedAtId?: string;
  qrId?: string;
  timerId?: string;
  timerTextId?: string;
  cardId?: string;
  className?: string;
  showHeader?: boolean;
  showTimer?: boolean;
  showLocation?: boolean;
  showHelp?: boolean;
  showActions?: boolean;
  actionsHidden?: boolean;
  extraMeta?: QrMetaRow[];
  onRegenerate?: () => void;
  regenerateLabel?: string;
  children?: ReactNode;
};

export function QrStandardCard({
  caseType,
  value,
  code,
  subtitle,
  generatedAt,
  location,
  locationFallback = 'Coordenadas no incluidas en este QR',
  locationId,
  generatedAtId,
  qrId,
  timerId,
  timerTextId,
  cardId,
  className,
  showHeader = true,
  showTimer = true,
  showLocation = true,
  showHelp = true,
  showActions = true,
  actionsHidden = true,
  extraMeta = [],
  onRegenerate,
  regenerateLabel = 'Generar nuevo QR',
  children,
}: QrStandardCardProps) {
  const definition = QR_CASE_DEFINITIONS[caseType];
  const remaining = useQrCountdown(generatedAt, showTimer);
  const locationText = formatPickupLocation(location) || locationFallback;
  const expired = showTimer && remaining <= 0;
  const expiring = showTimer && remaining > 0 && remaining <= 60;
  const [helpOpen, setHelpOpen] = useState(false);
  const timerText = expired
    ? 'QR expirado'
    : `Expira en ${pad(Math.floor(remaining / 60))}:${pad(remaining % 60)}`;

  return (
    <section className={`qr-standard-card${className ? ` ${className}` : ''}`} id={cardId}>
      {showHeader && (
        <header className="qr-standard-head">
          <span className="qr-standard-head-icon" aria-hidden="true">{definition.icon}</span>
          <div className="qr-standard-head-text">
            <h3>{definition.title}</h3>
            {subtitle && <p className="qr-standard-head-subtitle">{subtitle}</p>}
            {code && <p className="qr-standard-head-code">ID {code}</p>}
            {generatedAt && (
              <p className="qr-standard-head-generated" id={generatedAtId}>
                Generado: {formatQrDateTime(generatedAt)}
              </p>
            )}
          </div>
          {showHelp && (
            <div className="qr-standard-head-controls">
              <button
                className="qr-standard-icon-btn"
                type="button"
                aria-label="Ayuda e instrucciones"
                title="Ayuda e instrucciones"
                onClick={() => setHelpOpen(true)}
              >
                <HelpIcon />
              </button>
            </div>
          )}
        </header>
      )}

      <div className="qr-standard-frame">
        <QrCodeSvg
          id={qrId}
          className="qr-standard-code"
          value={value}
          title={`${definition.title}${code ? ` del envío ${code}` : ''}`}
        />
      </div>

      {(showTimer || showLocation) && (
        <div className="qr-standard-chips">
          {showTimer && (
            <span
              className={`qr-standard-chip timer${expiring ? ' is-expiring' : ''}${expired ? ' is-expired' : ''}`}
              id={timerId}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span id={timerTextId}>{timerText}</span>
            </span>
          )}
          {showLocation && (
            <span
              className={`qr-standard-chip location${formatPickupLocation(location) ? '' : ' is-missing'}`}
              id={locationId}
            >
              <span aria-hidden="true">📍</span>
              <span>{locationText}</span>
            </span>
          )}
        </div>
      )}

      {expired && (
        <div className="qr-standard-expired" role="status">
          <span>El tiempo de vigencia terminó. El código seguirá visible, pero debes generar uno nuevo antes de usarlo.</span>
          {onRegenerate && (
            <button className="qr-standard-regenerate" type="button" onClick={onRegenerate}>
              {regenerateLabel}
            </button>
          )}
        </div>
      )}

      {extraMeta.length > 0 && (
        <dl className="qr-standard-meta">
          {extraMeta.map((row, index) => (
            <div key={`${row.label}-${row.value}-${index}`}>
              <dt>{row.label}</dt>
              <dd id={row.id}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {children}

      {showActions && value && (
        <QrActionButtons caseType={caseType} code={code} value={value} hidden={actionsHidden} />
      )}

      {helpOpen && <QrInstructionsDialog caseType={caseType} onClose={() => setHelpOpen(false)} />}
    </section>
  );
}

export type QrStandardModalProps = QrStandardCardProps & {
  onClose: () => void;
  status?: 'loading' | 'error' | 'ready';
  statusMessage?: string;
  onRetry?: () => void;
  retryId?: string;
  overlayId?: string;
  modalTitle?: string;
  modalSubtitle?: string;
  footer?: ReactNode;
  titleId?: string;
};

export function QrStandardModal({
  onClose,
  status = 'ready',
  statusMessage,
  onRetry,
  retryId,
  overlayId,
  modalTitle,
  modalSubtitle,
  footer,
  titleId = 'qrStandardTitle',
  caseType,
  code,
  value,
  generatedAt,
  generatedAtId,
  showHelp = true,
  actionsHidden = true,
  ...cardProps
}: QrStandardModalProps) {
  const definition = QR_CASE_DEFINITIONS[caseType];
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (helpOpen) setHelpOpen(false);
      else onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [helpOpen, onClose]);

  const title = modalTitle || definition.title;

  return createPortal(
    <>
      <div
        className="qr-standard-overlay"
        id={overlayId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={event => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section className="qr-standard-modal">
          <header className="qr-standard-modal-header">
            <span className="qr-standard-modal-icon" aria-hidden="true">{definition.icon}</span>
            <div className="qr-standard-modal-title">
              <h2 id={titleId}>{title}</h2>
              {modalSubtitle && <p className="qr-standard-modal-subtitle">{modalSubtitle}</p>}
              {code && <p className="qr-standard-modal-code">ID {code}</p>}
              {generatedAt && (
                <p className="qr-standard-modal-generated" id={generatedAtId}>
                  Generado: {formatQrDateTime(generatedAt)}
                </p>
              )}
            </div>
            <div className="qr-standard-modal-controls">
              {showHelp && (
                <button
                  className="qr-standard-icon-btn"
                  type="button"
                  aria-label="Ayuda e instrucciones"
                  title="Ayuda e instrucciones"
                  onClick={() => setHelpOpen(true)}
                >
                  <HelpIcon />
                </button>
              )}
              <button
                className="qr-standard-close"
                type="button"
                aria-label="Cerrar"
                title="Cerrar"
                onClick={onClose}
              >
                ×
              </button>
            </div>
          </header>

          <div className="qr-standard-modal-body">
            {status === 'loading' ? (
              <div className="qr-standard-state" role="status">
                <span className="qr-standard-spinner" aria-hidden="true" />
                <p>{statusMessage || 'Generando código QR…'}</p>
              </div>
            ) : status === 'error' ? (
              <div className="qr-standard-state is-error" role="alert">
                <span className="qr-standard-state-icon" aria-hidden="true">⚠️</span>
                <p>{statusMessage || 'No fue posible generar el código QR.'}</p>
                {onRetry && (
                  <button className="qr-standard-retry" id={retryId} type="button" onClick={onRetry}>
                    Intentar de nuevo
                  </button>
                )}
              </div>
            ) : (
              <QrStandardCard
                caseType={caseType}
                code={code}
                value={value}
                generatedAt={generatedAt}
                generatedAtId={generatedAtId}
                showHeader={false}
                showActions={false}
                {...cardProps}
              />
            )}
          </div>

          {status === 'ready' && (footer || value) && (
            <footer className="qr-standard-modal-footer">
              {footer && <div className="qr-standard-footer-primary">{footer}</div>}
              {value && <QrActionButtons caseType={caseType} code={code} value={value} hidden={actionsHidden} />}
            </footer>
          )}
        </section>
      </div>

      {helpOpen && <QrInstructionsDialog caseType={caseType} onClose={() => setHelpOpen(false)} />}
    </>,
    document.body,
  );
}
