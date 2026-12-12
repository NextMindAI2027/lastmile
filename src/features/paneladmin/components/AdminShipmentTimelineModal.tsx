import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getShipmentTimeline,
  type AuthSession,
  type ShipmentStatusHistoryItem,
  type VisibleShipment,
} from '../../../services/auth';
import TimelineTrack from '../../timeline/components/TimelineTrack';
import type { TimelineShipmentContext } from '../../timeline/models/timeline.model';
import { buildTimelineViewModel } from '../../timeline/utils/timeline';
import { errorMessage } from '../utils/paneladmin.helpers';
import { AdminStatusPill } from './AdminTableParts';
import '../../timeline/pages/timeline.css';

type Props = {
  session: AuthSession;
  shipment: VisibleShipment;
  onClose: () => void;
};

export default function AdminShipmentTimelineModal({ session, shipment, onClose }: Props) {
  const [events, setEvents] = useState<ShipmentStatusHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stageNote, setStageNote] = useState<string | null>(null);

  const mounted = useRef(true);
  const timelineRequest = useRef(0);
  const stageNoteTimer = useRef<number | null>(null);

  const loadTimeline = useCallback(async () => {
    const requestId = ++timelineRequest.current;
    setLoading(true);
    setError(null);
    try {
      const rows = await getShipmentTimeline(session, shipment.id);
      if (!mounted.current || requestId !== timelineRequest.current) return;
      setEvents(Array.isArray(rows) ? rows : []);
    } catch (loadError) {
      if (!mounted.current || requestId !== timelineRequest.current) return;
      setEvents([]);
      setError(errorMessage(loadError, 'No fue posible cargar el timeline del envío'));
    } finally {
      if (mounted.current && requestId === timelineRequest.current) setLoading(false);
    }
  }, [session, shipment.id]);

  useEffect(() => {
    mounted.current = true;
    void loadTimeline();
    return () => {
      mounted.current = false;
      if (stageNoteTimer.current !== null) window.clearTimeout(stageNoteTimer.current);
    };
  }, [loadTimeline]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const context = useMemo<TimelineShipmentContext>(() => ({
    shipmentId: shipment.id,
    canClose: false,
    code: shipment.code,
    origin: shipment.origin,
    destination: shipment.destination,
    transport: shipment.carrier_name || '',
    recipientName: shipment.recipient_name || '',
    status: shipment.status,
    createdAt: shipment.created_at,
    suggestedDeliveryAt: shipment.suggested_delivery_at ?? null,
    actualDeliveryAt: shipment.actual_delivery_at ?? null,
    pickupDeliverySeconds: shipment.pickup_delivery_seconds ?? null,
    deliveryDelaySeconds: shipment.delivery_delay_seconds ?? null,
    timelineEvents: events,
  }), [events, shipment]);

  const viewModel = useMemo(() => buildTimelineViewModel(context), [context]);

  const handleStageClick = useCallback((stage: string) => {
    setStageNote(`Detalle del estado: ${stage.replaceAll('_', ' ')}`);
    if (stageNoteTimer.current !== null) window.clearTimeout(stageNoteTimer.current);
    stageNoteTimer.current = window.setTimeout(() => {
      setStageNote(null);
      stageNoteTimer.current = null;
    }, 2600);
  }, []);

  return createPortal(
    <div
      className="admin-timeline-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminShipmentTimelineTitle"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="admin-timeline-modal">
        <div className="admin-timeline-header">
          <div className="admin-timeline-header-icon" aria-hidden="true">📜</div>
          <div className="admin-timeline-header-text">
            <h3 id="adminShipmentTimelineTitle">Timeline del envío</h3>
            <div className="admin-timeline-header-sub">
              <span className="package-id admin-strong">{shipment.code}</span>
              <span>•</span>
              <span>
                {shipment.sender_name}
                {shipment.sender_email ? ` · ${shipment.sender_email}` : ''}
              </span>
              <span>•</span>
              <span>{shipment.origin} → {shipment.destination}</span>
            </div>
            <div className="admin-timeline-header-meta">
              <AdminStatusPill status={shipment.status} />
            </div>
          </div>
          <button
            className="admin-timeline-close"
            type="button"
            aria-label="Cerrar timeline del envío"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="admin-timeline-body">
          {loading ? (
            <div className="admin-timeline-state">
              <div className="admin-timeline-state-icon" aria-hidden="true">🕒</div>
              <div className="admin-timeline-state-title">Cargando timeline…</div>
              <div className="admin-timeline-state-text">Estamos consultando el historial de estados del envío.</div>
            </div>
          ) : error ? (
            <div className="admin-timeline-state">
              <div className="admin-timeline-state-icon" aria-hidden="true">⚠️</div>
              <div className="admin-timeline-state-title">No fue posible cargar el timeline</div>
              <div className="admin-timeline-state-text">{error}</div>
              <button className="btn btn-ghost" type="button" onClick={() => void loadTimeline()}>
                Reintentar
              </button>
            </div>
          ) : (
            <>
              <div className="admin-timeline-summary">
                <div className="admin-timeline-summary-row">
                  <span>Progreso del envío</span>
                  <strong>{viewModel.progressPercent}%</strong>
                </div>
                <div
                  className="admin-timeline-progress"
                  role="progressbar"
                  aria-label="Avance total del envío"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={viewModel.progressPercent}
                >
                  <span style={{ width: `${viewModel.progressPercent}%` }} />
                </div>
                <div className="admin-timeline-summary-caption">
                  {viewModel.progressSummary} · {shipment.recipient_name || 'Receptor no asignado'}
                </div>
              </div>

              <TimelineTrack viewModel={viewModel} onStageClick={handleStageClick} />

              {stageNote && (
                <div className="admin-timeline-stage-note" role="status" aria-live="polite">
                  {stageNote}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
