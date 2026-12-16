import type { ShipmentStatusHistoryItem } from '../../../services/auth';
import type {
  TimeLineViewModel,
  TimelineDynamicEventView,
  TimelineEventTone,
  TimelineShipmentContext,
  TimelineStageState,
  TimelineStageView,
  TimelineTransitionView,
} from '../models/timeline.model';

const STAGES = [
  { key: 'CREADO', label: 'CREADO', description: 'Solicitud de entrega creada.' },
  { key: 'EN_PUJA', label: 'EN PUJA', description: 'El envío está disponible para recibir ofertas.' },
  { key: 'ASIGNADO', label: 'ASIGNADO', description: 'El transportador fue asignado al envío.' },
  { key: 'RECOGIDO', label: 'RECOGIDO', description: 'El paquete fue recogido en el origen.' },
  { key: 'EN_TRANSITO', label: 'EN TRÁNSITO', description: 'El paquete se encuentra en camino al destino.' },
  { key: 'ENTREGA', label: 'ENTREGA', description: 'El receptor confirmó la entrega.' },
  { key: 'CIERRE', label: 'CIERRE', description: 'Cierre del envío.' },
] as const;

const STATUS_STAGE: Record<string, number> = {
  CREADO: 0,
  EN_PUJA: 1,
  ASIGNADA: 2,
  ASIGNADA_PREFERENTE: 2,
  PENDIENTE_RECOGIDA: 2,
  EN_TRANSITO: 4,
  DEVOLUCION_EN_TRANSITO: 4,
  ENTREGADO: 5,
  DEVOLUCION_RECIBIDA: 6,
  CERRADO: 6,
  CANCELADA: 0,
};

const CURRENT_STATUS_STAGE: Record<string, number> = {
  ...STATUS_STAGE,
  INCIDENTE: 4,
  NO_ENTREGADO: 4,
  DEVOLUCION: 4,
};

const BRANCH_STATUSES: Record<string, { label: string; description: string; tone: TimelineEventTone; icon: string }> = {
  INCIDENTE: {
    label: 'INCIDENTE',
    description: 'Se registró un incidente que afecta la entrega del envío.',
    tone: 'incident',
    icon: '!',
  },
  NO_ENTREGADO: {
    label: 'NO ENTREGADO',
    description: 'El envío no pudo ser entregado en el destino.',
    tone: 'no-entregado',
    icon: '×',
  },
  DEVOLUCION: {
    label: 'DEVOLUCIÓN',
    description: 'El receptor rechazó el paquete y se inició el proceso de devolución.',
    tone: 'incident',
    icon: '↩',
  },
};

const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' });

export function normalizeTimelineStatus(value: unknown): string {
  return String(value || 'CREADO').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function formatTimelineDate(value?: string | null): string {
  if (!value) return 'Sin fecha registrada';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha registrada';
  return dateFormatter.format(date);
}

export function formatTimelineDuration(seconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(seconds / 60));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  return parts.length ? parts.join(' ') : 'menos de 1 minuto';
}

function durationLabel(seconds?: number | null): string | null {
  if (seconds == null || seconds <= 0) return null;
  return formatTimelineDuration(seconds);
}

function eventDurations(events: ShipmentStatusHistoryItem[], createdAt?: string) {
  const durations = new Map<ShipmentStatusHistoryItem, number | null>();
  let previousMs = createdAt ? new Date(createdAt).getTime() : null;
  if (previousMs != null && Number.isNaN(previousMs)) previousMs = null;
  for (const event of events) {
    const currentMs = new Date(event.occurred_at).getTime();
    const seconds = typeof event.elapsed_seconds === 'number'
      ? event.elapsed_seconds
      : previousMs != null ? Math.max(0, Math.round((currentMs - previousMs) / 1000)) : null;
    durations.set(event, seconds);
    previousMs = currentMs;
  }
  return durations;
}

function transitionLabel(event: ShipmentStatusHistoryItem) {
  const toStatus = normalizeTimelineStatus(event.to_status).replaceAll('_', ' ');
  return event.from_status
    ? `${normalizeTimelineStatus(event.from_status).replaceAll('_', ' ')} → ${toStatus}`
    : toStatus;
}

function sortEvents(events: ShipmentStatusHistoryItem[]) {
  return events
    .filter(event => event && event.to_status && event.occurred_at && !Number.isNaN(new Date(event.occurred_at).getTime()))
    .slice()
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());
}

function stageStatus(
  index: number,
  currentStage: number,
  shipmentStatus: string,
  hasDate: boolean,
  hasEvent: boolean,
): TimelineStageState {
  if (shipmentStatus === 'CANCELADA') return index === 0 ? 'completed' : 'pending';
  if (shipmentStatus === 'CERRADO') return 'completed';
  if (shipmentStatus === 'ENTREGADO') return index <= 5 ? 'completed' : 'pending';
  if (index < currentStage) return 'completed';
  if (index === currentStage) {
    if (BRANCH_STATUSES[shipmentStatus]) return hasEvent || hasDate ? 'completed' : 'pending';
    return index === 0 || hasDate || hasEvent ? 'active' : 'pending';
  }
  if (hasEvent) return 'completed';
  return 'pending';
}

function buildTransition(event: ShipmentStatusHistoryItem, index: number, durations: Map<ShipmentStatusHistoryItem, number | null>): TimelineTransitionView {
  const seconds = durations.get(event) ?? event.elapsed_seconds;
  return {
    id: event.id || `transition-${index}`,
    dateLabel: formatTimelineDate(event.occurred_at),
    transitionLabel: transitionLabel(event),
    durationLabel: durationLabel(seconds),
    observation: event.observation?.trim() || null,
  };
}

export function buildTimelineViewModel(context: TimelineShipmentContext): TimeLineViewModel {
  const shipmentStatus = normalizeTimelineStatus(context.status);
  const events = sortEvents(context.timelineEvents || []);
  const durations = eventDurations(events, context.createdAt);
  const pickupEvent = [...events].reverse().find(event => normalizeTimelineStatus(event.to_status) === 'EN_TRANSITO');
  const deliveryEvent = [...events].reverse().find(event => normalizeTimelineStatus(event.to_status) === 'ENTREGADO');
  const pickupDeliverySeconds = context.pickupDeliverySeconds
    ?? (pickupEvent && deliveryEvent
      ? Math.max(0, Math.round(
        (new Date(deliveryEvent.occurred_at).getTime() - new Date(pickupEvent.occurred_at).getTime()) / 1000,
      ))
      : null);
  const actualDeliveryAt = deliveryEvent?.occurred_at || context.actualDeliveryAt;
  const lateDeliverySeconds = context.deliveryDelaySeconds
    ?? (context.suggestedDeliveryAt && actualDeliveryAt
      ? Math.max(0, Math.round(
        (new Date(actualDeliveryAt).getTime() - new Date(context.suggestedDeliveryAt).getTime()) / 1000,
      ))
      : null);
  const isLateDelivery = lateDeliverySeconds != null && lateDeliverySeconds > 0;
  const currentStage = CURRENT_STATUS_STAGE[shipmentStatus] ?? 0;
  const stageEvents = new Map<number, ShipmentStatusHistoryItem[]>();
  const dynamicEvents: ShipmentStatusHistoryItem[] = [];

  for (const event of events) {
    const eventStatus = normalizeTimelineStatus(event.to_status);
    const eventStage = STATUS_STAGE[eventStatus];
    if (eventStage == null) {
      dynamicEvents.push(event);
      continue;
    }
    const group = stageEvents.get(eventStage) || [];
    group.push(event);
    stageEvents.set(eventStage, group);
  }

  const transitEvents = stageEvents.get(4) || [];
  const lastTransitEvent = transitEvents[transitEvents.length - 1];
  const lastDynamicEvent = [...dynamicEvents]
    .reverse()
    .find(event => normalizeTimelineStatus(event.to_status) === shipmentStatus);
  const reachedStages = [...stageEvents.keys(), currentStage, 0];
  const progressStage = Math.min(Math.max(...reachedStages), STAGES.length - 1);
  const progress = events.length === 0 ? 0 : Math.round(((progressStage + 1) / STAGES.length) * 100);
  const timelineCode = context.code || 'Sin código';

  const dynamicViews: TimelineDynamicEventView[] = dynamicEvents.map(event => {
    const status = normalizeTimelineStatus(event.to_status);
    const branch = BRANCH_STATUSES[status];
    const isCurrent = event === lastDynamicEvent;
    const state = isCurrent ? 'active' : 'completed';
    const tone = branch?.tone || 'recorded';
    const icon = isCurrent ? '↻' : branch?.icon || '✓';
    const statusLabel = isCurrent ? 'Estado actual' : 'Registrado';
    const title = branch?.label || status.replaceAll('_', ' ');
    const description = branch?.description || 'Transición guardada en el historial del envío.';
    const seconds = durations.get(event) ?? event.elapsed_seconds;
    return {
      id: event.id || `${status}-${event.occurred_at}`,
      status,
      state,
      tone,
      icon,
      statusLabel,
      title,
      description,
      dateLabel: formatTimelineDate(event.occurred_at),
      transitionLabel: transitionLabel(event),
      durationLabel: durationLabel(seconds),
      observation: event.observation?.trim() || null,
    };
  });

  const stages: TimelineStageView[] = STAGES.map((stage, index) => {
    const group = index === 3
      ? (lastTransitEvent ? [lastTransitEvent] : [])
      : (stageEvents.get(index) || []);
    const event = group[group.length - 1];
    const knownDate = index === 0
      ? (event?.occurred_at || context.createdAt)
      : event?.occurred_at || (index === 5 && shipmentStatus === 'ENTREGADO' ? context.actualDeliveryAt : null);
    const state = stageStatus(index, currentStage, shipmentStatus, Boolean(knownDate), Boolean(event));
    const isCurrent = state === 'active';
    const statusLabel = state === 'completed' ? 'Completado' : isCurrent ? 'En curso' : 'Pendiente';
    const icon = state === 'completed' ? '✓' : isCurrent ? '↻' : '·';
    const transition = event ? transitionLabel(event) : '';
    const route = stage.key === 'EN_TRANSITO' && context.origin && context.destination
      ? `${formatTimelineDate(knownDate)} · Ruta ${context.origin} → ${context.destination}`
      : formatTimelineDate(knownDate);
    const dateLabel = stage.key === 'ENTREGA'
      ? `Fecha de recibo: ${formatTimelineDate(knownDate)}`
      : route;
    const isCanonicalEventStage = Boolean(event && index !== 3 && index === STATUS_STAGE[normalizeTimelineStatus(event.to_status)]);
    const earlierEvents = index === 3 ? [] : group.slice(0, -1);
    const stageDuration = event && index !== 3
      ? (durations.get(event) ?? event.elapsed_seconds)
      : null;

    return {
      key: stage.key,
      label: stage.label,
      description: stage.description,
      state,
      statusLabel,
      icon,
      dateLabel,
      transitionLabel: transition,
      durationLabel: durationLabel(stageDuration),
      pickupDeliveryLabel: stage.key === 'ENTREGA' && pickupDeliverySeconds != null && pickupDeliverySeconds > 0
        ? formatTimelineDuration(pickupDeliverySeconds)
        : null,
      showLateNote: stage.key === 'ENTREGA' && isLateDelivery,
      observation: isCanonicalEventStage ? event?.observation?.trim() || null : null,
      transitions: earlierEvents.map((earlier, transitionIndex) => buildTransition(earlier, transitionIndex, durations)),
      suggestedDeliveryLabel: isCurrent && (context.estimatedDeliveryAt || context.suggestedDeliveryAt)
        ? [
            formatTimelineDate(context.estimatedDeliveryAt || context.suggestedDeliveryAt),
            context.estimatedRouteSeconds
              ? `recorrido estimado: ${formatTimelineDuration(context.estimatedRouteSeconds)}`
              : '',
          ].filter(Boolean).join(' · ')
        : null,
    };
  });

  return {
    page: 'timeline',
    code: timelineCode,
    headerTitle: `TIMELINE DEL ENVÍO ${timelineCode}`,
    originLabel: context.origin || 'Origen no registrado',
    destinationLabel: context.destination || 'Destino no registrado',
    senderName: context.senderName || 'Remitente no registrado',
    senderEmail: context.senderEmail || '',
    recipientLabel: `👤 ${context.recipientName || 'Receptor no asignado'}`,
    transportLabel: `🚚 ${context.transport || 'Transportador no asignado'}`,
    progressSummary: events.length
      ? `${Math.min(progressStage + 1, STAGES.length)} de ${STAGES.length} etapas`
      : 'Sin historial de estados',
    progressPercent: progress,
    eventsCount: events.length,
    hasEvents: events.length > 0,
    canClose: Boolean(
      context.shipmentId
      && context.canClose
      && (shipmentStatus === 'ENTREGADO' || shipmentStatus === 'DEVOLUCION_RECIBIDA')
    ),
    stages,
    dynamicEvents: dynamicViews,
  };
}
