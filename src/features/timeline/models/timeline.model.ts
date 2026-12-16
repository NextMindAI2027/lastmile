import type { ShipmentStatusHistoryItem } from '../../../services/auth';

/** Contexto que recibe la página desde el shell o desde los parámetros de la URL. */
export type TimelineShipmentContext = {
  shipmentId?: string;
  canClose?: boolean;
  code?: string;
  origin?: string;
  destination?: string;
  transport?: string;
  senderName?: string;
  senderEmail?: string;
  recipientName?: string;
  status?: string;
  createdAt?: string;
  suggestedDeliveryAt?: string | null;
  estimatedDeliveryAt?: string | null;
  estimatedRouteSeconds?: number | null;
  actualDeliveryAt?: string | null;
  pickupDeliverySeconds?: number | null;
  deliveryDelaySeconds?: number | null;
  timelineEvents?: ShipmentStatusHistoryItem[];
};

export type TimelineStageState = 'completed' | 'active' | 'pending';

/** Tonos visuales para eventos fuera de las etapas canónicas. */
export type TimelineEventTone = 'incident' | 'no-entregado' | 'recorded';

export interface TimelineTransitionView {
  id: string;
  dateLabel: string;
  transitionLabel: string;
  durationLabel: string | null;
  observation: string | null;
}

export interface TimelineStageView {
  key: string;
  label: string;
  description: string;
  state: TimelineStageState;
  statusLabel: string;
  icon: string;
  dateLabel: string;
  transitionLabel: string;
  durationLabel: string | null;
  pickupDeliveryLabel: string | null;
  showLateNote: boolean;
  observation: string | null;
  transitions: TimelineTransitionView[];
  suggestedDeliveryLabel: string | null;
}

export interface TimelineDynamicEventView {
  id: string;
  status: string;
  state: 'completed' | 'active';
  tone: TimelineEventTone;
  icon: string;
  statusLabel: string;
  title: string;
  description: string;
  dateLabel: string;
  transitionLabel: string;
  durationLabel: string | null;
  observation: string | null;
}

export interface TimeLineViewModel {
  readonly page: 'timeline';
  code: string;
  headerTitle: string;
  originLabel: string;
  destinationLabel: string;
  senderName: string;
  senderEmail: string;
  recipientLabel: string;
  transportLabel: string;
  progressSummary: string;
  progressPercent: number;
  eventsCount: number;
  hasEvents: boolean;
  canClose: boolean;
  stages: TimelineStageView[];
  dynamicEvents: TimelineDynamicEventView[];
}
