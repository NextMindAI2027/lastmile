import type { ShipmentStatusHistoryItem } from '../../../services/auth';

export interface TrackingPoint {
  lat: number;
  lng: number;
}

export type TrackingTimelineState = 'completed' | 'current' | 'pending';

export interface TrackingTimelineEntry {
  id: string;
  label: string;
  description: string;
  timeLabel: string;
  state: TrackingTimelineState;
}

export interface TrackingShipmentData {
  shipmentId: string;
  code: string;
  status: string;
  statusLabel: string;
  origin: string;
  destination: string;
  carrierName: string;
  description: string;
  weightKg: number | null;
  distanceKm: number | null;
  suggestedDeliveryAt: string | null;
  estimatedDeliveryAt: string | null;
  estimatedRouteSeconds: number | null;
  actualDeliveryAt: string | null;
  pickedUpAt: string | null;
  pickupValidatedAt: string | null;
  pickupPoint: TrackingPoint | null;
  timelineEvents: ShipmentStatusHistoryItem[];
}

export interface TrackingRoutePlan {
  points: TrackingPoint[];
  origin: TrackingPoint;
  destination: TrackingPoint;
  totalDistanceKm: number;
}

export interface TrackingRouteState {
  completed: TrackingPoint[];
  pending: TrackingPoint[];
  driver: TrackingPoint;
  progress: number;
}

export interface TrackingMapMarkerConfig {
  id: string;
  kind: 'origin' | 'destination' | 'driver' | 'user';
  position: TrackingPoint;
  title: string;
  description: string;
}

export interface TrackingMapLineConfig {
  id: string;
  points: TrackingPoint[];
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

export interface TrackingMapSnapshot {
  lines: TrackingMapLineConfig[];
  markers: TrackingMapMarkerConfig[];
  fitPoints: TrackingPoint[];
}

export interface TrackingMapHandle {
  updateDriver: (position: TrackingPoint) => void;
  centerRoute: () => void;
  invalidateSize: () => void;
  destroy: () => void;
}

/**
 * Contrato de integración del mapa. El componente incluye Leaflet como
 * proveedor por defecto, pero cualquier SDK (por ejemplo Google Maps) puede
 * implementar esta misma interfaz y pasarse mediante la prop `mapProvider`.
 */
export type TrackingMapProvider = (
  container: HTMLElement,
  snapshot: TrackingMapSnapshot,
) => TrackingMapHandle;
