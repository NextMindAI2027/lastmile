import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getSession, type AuthSession, type VisibleShipment } from '../../../services/auth';
import TimelineTrack from '../components/TimelineTrack';
import type { TimelineShipmentContext } from '../models/timeline.model';
import { timelineService } from '../services/timeline.service';
import { buildTimelineViewModel } from '../utils/timeline';
import './timeline.css';

type Props = { embedded?: boolean; shipment?: TimelineShipmentContext };
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

function parseSeconds(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function contextFromQuery(params: URLSearchParams): TimelineShipmentContext {
  return {
    shipmentId: params.get('shipmentId') || undefined,
    code: params.get('code') || '',
    origin: params.get('origin') || '',
    destination: params.get('destination') || '',
    transport: params.get('transport') || '',
    senderName: params.get('senderName') || '',
    senderEmail: params.get('senderEmail') || '',
    recipientName: params.get('recipientName') || '',
    status: params.get('status') || 'CREADO',
    createdAt: params.get('createdAt') || undefined,
    suggestedDeliveryAt: params.get('suggestedDeliveryAt') || null,
    estimatedDeliveryAt: params.get('estimatedDeliveryAt') || null,
    estimatedRouteSeconds: parseSeconds(params.get('estimatedRouteSeconds')),
    actualDeliveryAt: params.get('actualDeliveryAt') || null,
    deliveryDelaySeconds: parseSeconds(params.get('deliveryDelaySeconds')),
  };
}

/** Reproduce la resolución de contexto del behavior legacy: props primero, URL después. */
function resolveContext(
  shipment: TimelineShipmentContext | undefined,
  query: TimelineShipmentContext,
): TimelineShipmentContext {
  return {
    shipmentId: shipment?.shipmentId || query.shipmentId,
    canClose: shipment?.canClose ?? false,
    code: shipment?.code || query.code || '',
    origin: shipment?.origin || query.origin || '',
    destination: shipment?.destination || query.destination || '',
    transport: shipment?.transport || query.transport || '',
    senderName: shipment?.senderName || query.senderName || '',
    senderEmail: shipment?.senderEmail || query.senderEmail || '',
    recipientName: shipment?.recipientName || query.recipientName || '',
    status: shipment?.status || query.status || 'CREADO',
    createdAt: shipment?.createdAt || query.createdAt,
    suggestedDeliveryAt: shipment?.suggestedDeliveryAt || query.suggestedDeliveryAt || null,
    estimatedDeliveryAt: shipment?.estimatedDeliveryAt || query.estimatedDeliveryAt || null,
    estimatedRouteSeconds: shipment?.estimatedRouteSeconds ?? query.estimatedRouteSeconds ?? null,
    actualDeliveryAt: shipment?.actualDeliveryAt || query.actualDeliveryAt || null,
    pickupDeliverySeconds: shipment?.pickupDeliverySeconds ?? null,
    deliveryDelaySeconds: shipment?.deliveryDelaySeconds ?? query.deliveryDelaySeconds ?? null,
    timelineEvents: shipment?.timelineEvents || [],
  };
}

function mergeRemoteContext(
  base: TimelineShipmentContext,
  remote: TimelineShipmentContext | null,
): TimelineShipmentContext {
  if (!remote) return base;
  return {
    shipmentId: remote.shipmentId || base.shipmentId,
    canClose: remote.canClose ?? base.canClose,
    code: remote.code || base.code,
    origin: remote.origin || base.origin,
    destination: remote.destination || base.destination,
    transport: remote.transport || base.transport,
    senderName: remote.senderName || base.senderName,
    senderEmail: remote.senderEmail || base.senderEmail,
    recipientName: remote.recipientName || base.recipientName,
    status: remote.status || base.status,
    createdAt: remote.createdAt || base.createdAt,
    suggestedDeliveryAt: remote.suggestedDeliveryAt ?? base.suggestedDeliveryAt,
    estimatedDeliveryAt: remote.estimatedDeliveryAt ?? base.estimatedDeliveryAt,
    estimatedRouteSeconds: remote.estimatedRouteSeconds ?? base.estimatedRouteSeconds,
    actualDeliveryAt: remote.actualDeliveryAt ?? base.actualDeliveryAt,
    pickupDeliverySeconds: remote.pickupDeliverySeconds ?? base.pickupDeliverySeconds,
    deliveryDelaySeconds: remote.deliveryDelaySeconds ?? base.deliveryDelaySeconds,
    timelineEvents: remote.timelineEvents ?? base.timelineEvents,
  };
}

function shipmentToContext(shipment: VisibleShipment, session: AuthSession): TimelineShipmentContext {
  const currentUser = session.user;
  const canClose = Boolean(currentUser.is_admin)
    || String(currentUser.role || '').trim().toLowerCase() === 'administrador'
    || String(shipment.sender_id || '') === String(currentUser.id || '');
  return {
    shipmentId: String(shipment.id),
    canClose,
    code: shipment.code,
    origin: shipment.origin,
    destination: shipment.destination,
    transport: shipment.carrier_name || '',
    senderName: shipment.sender_name || '',
    senderEmail: shipment.sender_email || '',
    recipientName: shipment.recipient_name,
    status: shipment.status,
    createdAt: shipment.created_at,
    suggestedDeliveryAt: shipment.suggested_delivery_at,
    estimatedDeliveryAt: shipment.estimated_delivery_at,
    estimatedRouteSeconds: shipment.estimated_route_seconds,
    actualDeliveryAt: shipment.actual_delivery_at,
    pickupDeliverySeconds: shipment.pickup_delivery_seconds,
    deliveryDelaySeconds: shipment.delivery_delay_seconds,
  };
}

export default function TimeLinePage({ embedded = false, shipment }: Props) {
  const [searchParams] = useSearchParams();
  const queryContext = useMemo(() => contextFromQuery(searchParams), [searchParams]);
  const isEmbedded = embedded || searchParams.has('embed');
  const baseContext = useMemo(
    () => resolveContext(embedded ? shipment : undefined, queryContext),
    [embedded, shipment, queryContext],
  );
  const [remoteContext, setRemoteContext] = useState<TimelineShipmentContext | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [closing, setClosing] = useState(false);
  const [progressWidth, setProgressWidth] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const closingRef = useRef(false);

  const context = useMemo(() => mergeRemoteContext(baseContext, remoteContext), [baseContext, remoteContext]);
  const viewModel = useMemo(() => buildTimelineViewModel(context), [context]);
  const closeIsReturn = String(context.status || '').trim().toUpperCase().replace(/[\s-]+/g, '_') === 'DEVOLUCION_RECIBIDA';

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
  }, []);

  /** Completa el contexto con los datos actuales del envío, incluido el remitente. */
  useEffect(() => {
    setRemoteContext(null);
    const shipmentId = baseContext.shipmentId;
    if (!shipmentId) return;
    const session = getSession();
    if (!session) return;
    let cancelled = false;

    void (async () => {
      const next: TimelineShipmentContext = {};
      try {
        const current = await timelineService.loadShipment(session, shipmentId);
        if (cancelled) return;
        if (current) Object.assign(next, shipmentToContext(current, session));
      } catch (error) {
        console.warn('No fue posible cargar los datos actuales del envío:', error);
      }
      if (!embedded) {
        try {
          next.timelineEvents = await timelineService.loadEvents(session, shipmentId);
        } catch (error) {
          console.warn('No fue posible cargar la trazabilidad del envío:', error);
        }
      }
      if (!cancelled) setRemoteContext(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [baseContext.shipmentId, embedded]);

  useEffect(() => {
    if (isEmbedded) return;
    const previousTitle = document.title;
    document.title = `Timeline - Envío ${viewModel.code} | Envío Fácil`;
    return () => {
      document.title = previousTitle;
    };
  }, [isEmbedded, viewModel.code]);

  useEffect(() => {
    const timer = window.setTimeout(() => setProgressWidth(viewModel.progressPercent), 100);
    return () => window.clearTimeout(timer);
  }, [viewModel.progressPercent]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      showToast(
        viewModel.eventsCount
          ? `Envío ${viewModel.code}: historial actualizado`
          : `Envío ${viewModel.code}: sin historial`,
        'info',
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, [showToast, viewModel.code, viewModel.eventsCount]);

  const handleBack = useCallback(() => {
    if (isEmbedded) window.dispatchEvent(new CustomEvent('close-shipment-timeline'));
    else window.history.back();
  }, [isEmbedded]);

  const handleStageClick = useCallback((stage: string) => {
    showToast(`Detalle del estado: ${stage}`, 'info');
  }, [showToast]);

  const handleCloseShipment = useCallback(async () => {
    const shipmentId = context.shipmentId;
    if (!shipmentId || closingRef.current) return;
    const session = getSession();
    if (!session) {
      showToast('Sesión no disponible', 'error');
      return;
    }
    closingRef.current = true;
    setClosing(true);
    try {
      await timelineService.close(session, shipmentId);
      showToast('Envío cerrado. Ya no aparece en los dashboards.', 'success');
      window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-receptor-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
      closeTimer.current = window.setTimeout(() => {
        if (isEmbedded) window.dispatchEvent(new CustomEvent('close-shipment-timeline'));
      }, 900);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible cerrar el envío', 'error');
      closingRef.current = false;
      setClosing(false);
    }
  }, [context.shipmentId, isEmbedded, showToast]);

  return (
    <div className={`timeline-page${isEmbedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div
        className={`toast${toast ? ` ${toast.type} show` : ''}`}
        id="toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <header className="header">
        <div className="header-content">
          <button className="back-btn" id="backBtn" type="button" onClick={handleBack}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">{viewModel.headerTitle}</h1>
          <span className="live-badge"><span className="live-dot" />LIVE</span>
        </div>
      </header>

      <main className="main-container">
        <div className="package-banner">
          <div className="package-banner-icon">📦</div>
          <div className="package-banner-content">
            <div className="package-banner-title">
              <span>
                Envío <span className="package-id pkg-id">{viewModel.code}</span>
              </span>
              <span className="package-banner-sender">
                <span className="package-banner-sender-name">{viewModel.senderName}</span>
                {viewModel.senderEmail && (
                  <span className="package-banner-sender-email">{viewModel.senderEmail}</span>
                )}
              </span>
            </div>
            <div className="package-banner-meta">
              <span className="route-badge">
                <span>{viewModel.originLabel}</span>
                <span className="arrow">→</span>
                <span>{viewModel.destinationLabel}</span>
              </span>
              <span>{viewModel.recipientLabel}</span>
              <span>{viewModel.transportLabel}</span>
            </div>
          </div>
        </div>

        <div className="glass-card timeline-progress-card">
          <div className="card-header">
            <div className="card-header-left">
              <span className="icon">📊</span>
              <h3>PROGRESO DEL ENVÍO</h3>
            </div>
            <span className="progress-summary">{viewModel.progressSummary}</span>
          </div>
          <div className="progress-wrapper">
            <div className="progress-header">
              <span className="progress-label">Avance total</span>
              <span className="progress-value">{viewModel.progressPercent}%</span>
            </div>
            <div
              className="progress-bar"
              role="progressbar"
              aria-label="Avance total del envío"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={viewModel.progressPercent}
            >
              <div className="progress-fill" id="progressFill" style={{ width: `${progressWidth}%` }} />
            </div>
          </div>
        </div>

        <div className="glass-card timeline-card">
          <div className="card-header">
            <div className="card-header-left">
              <span className="icon">📜</span>
              <h3>HISTORIAL DE ESTADOS</h3>
            </div>
          </div>
          <TimelineTrack viewModel={viewModel} onStageClick={handleStageClick} />
        </div>

        <div className="glass-card shipment-close-card" id="shipmentCloseCard" hidden={!viewModel.canClose}>
          <div className="shipment-close-icon" aria-hidden="true">✅</div>
          <div className="shipment-close-content">
            <h3>{closeIsReturn ? 'Devolución recibida' : 'Envío entregado'}</h3>
            <p>
              {closeIsReturn
                ? 'La devolución fue recibida por el remitente. Si ya no necesitas gestionar este envío, puedes cerrarlo para retirarlo de los dashboards y bloquear nuevas operaciones.'
                : 'El paquete fue recibido. Si ya no necesitas gestionarlo, puedes cerrar el envío para retirarlo de los dashboards y bloquear nuevas operaciones.'}
            </p>
          </div>
          <button
            className="shipment-close-btn"
            id="closeShipmentBtn"
            type="button"
            disabled={closing}
            onClick={() => { void handleCloseShipment(); }}
          >
            {closing ? 'CERRANDO...' : 'CERRAR ENVÍO'}
          </button>
        </div>
      </main>
    </div>
  );
}
