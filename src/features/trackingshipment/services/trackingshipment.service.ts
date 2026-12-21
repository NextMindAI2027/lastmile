import {
  getShipmentTimeline,
  getVisibleShipments,
  recordTrackingQuery,
  type AuthSession,
  type ShipmentStatusHistoryItem,
  type VisibleShipment,
} from '../../../services/auth';
import type {
  TrackingMapSnapshot,
  TrackingPoint,
  TrackingRoutePlan,
  TrackingRouteState,
  TrackingShipmentData,
  TrackingTimelineEntry,
} from '../models/trackingshipment.model';

const TERMINAL_STATUSES = new Set(['ENTREGADO', 'DEVOLUCION_RECIBIDA', 'CERRADO', 'CANCELADA', 'VENCIDO']);
const PRE_PICKUP_STATUSES = new Set(['EN_PUJA', 'PENDIENTE_RECOGIDA', 'ASIGNADA', 'ASIGNADA_PREFERENTE', 'CREADO']);

const CITY_COORDINATES: Record<string, TrackingPoint> = {
  bogota: { lat: 4.711, lng: -74.0721 },
  medellin: { lat: 6.2442, lng: -75.5812 },
  cali: { lat: 3.4516, lng: -76.532 },
  barranquilla: { lat: 10.9685, lng: -74.7813 },
  cartagena: { lat: 10.391, lng: -75.4794 },
  bucaramanga: { lat: 7.1193, lng: -73.1227 },
  cucuta: { lat: 7.8891, lng: -72.4967 },
  pereira: { lat: 4.8143, lng: -75.6946 },
  manizales: { lat: 5.0689, lng: -75.5174 },
  armenia: { lat: 4.5339, lng: -75.6811 },
  santamarta: { lat: 11.2404, lng: -74.199 },
  ibague: { lat: 4.4389, lng: -75.2322 },
  villavicencio: { lat: 4.142, lng: -73.6266 },
  neiva: { lat: 2.9345, lng: -75.2809 },
  pasto: { lat: 1.2136, lng: -77.2811 },
  monteria: { lat: 8.748, lng: -75.8814 },
  sincelejo: { lat: 9.3047, lng: -75.3978 },
  valledupar: { lat: 10.4631, lng: -73.2532 },
  riohacha: { lat: 11.5444, lng: -72.9072 },
  tunja: { lat: 5.5353, lng: -73.3678 },
  quibdo: { lat: 5.6919, lng: -76.6583 },
  florencia: { lat: 1.6144, lng: -75.6062 },
  popayan: { lat: 2.4448, lng: -76.6147 },
  yopal: { lat: 5.3378, lng: -72.3959 },
  arauca: { lat: 7.0847, lng: -70.7591 },
  sanandres: { lat: 12.5847, lng: -81.7006 },
  leticia: { lat: -4.2153, lng: -69.9406 },
  puertocarren: { lat: 6.189, lng: -67.4859 },
  mitu: { lat: 1.253, lng: -70.2344 },
  inirida: { lat: 3.8653, lng: -67.9239 },
  sanjosedelguaviare: { lat: 2.5729, lng: -72.6459 },
  zipaquira: { lat: 5.0146, lng: -74.1585 },
  villadeleyva: { lat: 5.6328, lng: -73.5259 },
  puenteboyaca: { lat: 5.415, lng: -73.725 },
  chinchina: { lat: 4.9825, lng: -75.6036 },
  ansermanuevo: { lat: 5.1585, lng: -75.62 },
  launion: { lat: 5.68, lng: -75.85 },
  santabarbara: { lat: 6.01, lng: -75.65 },
};

const STATUS_LABELS: Record<string, string> = {
  CREADO: 'Creado',
  EN_PUJA: 'En puja',
  ASIGNADA: 'Asignada',
  ASIGNADA_PREFERENTE: 'Asignada preferente',
  PENDIENTE_RECOGIDA: 'Pendiente de recogida',
  EN_TRANSITO: 'En tránsito',
  INCIDENTE: 'Incidente',
  NO_ENTREGADO: 'No entregado',
  DEVOLUCION: 'Devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  ENTREGADO: 'Entregado',
  CERRADO: 'Cerrado',
  CANCELADA: 'Cancelada',
  VENCIDO: 'Vencido',
};

const TIMELINE_LABELS: Record<string, string> = {
  CREADO: 'Envío creado',
  EN_PUJA: 'En puja',
  ASIGNADA: 'Transportador asignado',
  ASIGNADA_PREFERENTE: 'Transportador preferente asignado',
  PENDIENTE_RECOGIDA: 'Pendiente de recogida',
  EN_TRANSITO: 'En ruta',
  INCIDENTE: 'Novedad reportada',
  NO_ENTREGADO: 'Entrega no realizada',
  DEVOLUCION: 'Paquete en devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  ENTREGADO: 'Entrega confirmada',
  CERRADO: 'Envío cerrado',
  CANCELADA: 'Envío cancelado',
  VENCIDO: 'El envío venció sin completar la entrega',
};

export function normalizeTrackingStatus(value: string): string {
  return String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function trackingStatusLabel(status: string): string {
  const normalized = normalizeTrackingStatus(status);
  return STATUS_LABELS[normalized] || normalized.replace(/_/g, ' ').toLowerCase().replace(/(^|\s)\S/g, letter => letter.toUpperCase());
}

export function isTrackingDelivered(status: string): boolean {
  return normalizeTrackingStatus(status) === 'ENTREGADO' || normalizeTrackingStatus(status) === 'CERRADO';
}

function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function hashText(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash);
}

function knownCityPoint(value: string): TrackingPoint | null {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  const cityKeys = Object.keys(CITY_COORDINATES).sort((left, right) => right.length - left.length);
  const match = cityKeys.find(key => normalized.includes(key));
  return match ? { ...CITY_COORDINATES[match] } : null;
}

export function resolveTrackingPoint(value: string, fallback: TrackingPoint): TrackingPoint {
  const normalized = normalizeText(value);
  if (!normalized) return { ...fallback };
  const cityPoint = knownCityPoint(value);
  if (cityPoint) return cityPoint;

  // Si la dirección no coincide con una ciudad conocida se usa la ciudad de
  // respaldo con un desplazamiento pequeño y estable. Así no se generan rutas
  // que cruzan el país por una dirección sin ciudad explícita.
  const hash = hashText(normalized);
  const latitudeOffset = ((hash % 41) - 20) / 1000;
  const longitudeOffset = (((hash >> 8) % 41) - 20) / 1000;
  return {
    lat: fallback.lat + latitudeOffset,
    lng: fallback.lng + longitudeOffset,
  };
}

function haversineKm(left: TrackingPoint, right: TrackingPoint): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const deltaLat = toRadians(right.lat - left.lat);
  const deltaLng = toRadians(right.lng - left.lng);
  const latitudeA = toRadians(left.lat);
  const latitudeB = toRadians(right.lat);
  const value =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(deltaLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function interpolate(left: TrackingPoint, right: TrackingPoint, ratio: number): TrackingPoint {
  return {
    lat: left.lat + (right.lat - left.lat) * ratio,
    lng: left.lng + (right.lng - left.lng) * ratio,
  };
}

function buildCurvedPoints(origin: TrackingPoint, destination: TrackingPoint): TrackingPoint[] {
  const points: TrackingPoint[] = [];
  const latDelta = destination.lat - origin.lat;
  const lngDelta = destination.lng - origin.lng;
  const curveLat = -lngDelta * 0.1;
  const curveLng = latDelta * 0.1;

  for (let index = 0; index <= 8; index += 1) {
    const ratio = index / 8;
    const curve = Math.sin(Math.PI * ratio);
    points.push({
      lat: origin.lat + latDelta * ratio + curveLat * curve,
      lng: origin.lng + lngDelta * ratio + curveLng * curve,
    });
  }
  return points;
}

function cumulativeDistances(points: TrackingPoint[]): number[] {
  const distances = [0];
  for (let index = 1; index < points.length; index += 1) {
    distances.push(distances[index - 1] + haversineKm(points[index - 1], points[index]));
  }
  return distances;
}

function pointAlongRoute(points: TrackingPoint[], progress: number): { point: TrackingPoint; segmentIndex: number } {
  if (points.length === 0) return { point: { lat: 4.711, lng: -74.0721 }, segmentIndex: 0 };
  if (points.length === 1) return { point: points[0], segmentIndex: 0 };
  const distances = cumulativeDistances(points);
  const total = distances[distances.length - 1];
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const target = total * clampedProgress;
  for (let index = 1; index < points.length; index += 1) {
    if (distances[index] >= target) {
      const segmentStart = distances[index - 1];
      const segmentLength = distances[index] - segmentStart;
      const ratio = segmentLength > 0 ? (target - segmentStart) / segmentLength : 0;
      return {
        point: interpolate(points[index - 1], points[index], ratio),
        segmentIndex: index - 1,
      };
    }
  }
  return { point: points[points.length - 1], segmentIndex: points.length - 1 };
}

function toFiniteNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatEstimatedRouteSeconds(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '---';
  const totalMinutes = Math.round(seconds / 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} día${days === 1 ? '' : 's'}`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes} min`);
  return parts.join(' ');
}

export function estimatedTrackingArrivalAt(data: TrackingShipmentData): string | null {
  if (data.estimatedDeliveryAt) return data.estimatedDeliveryAt;
  const routeStart = data.pickupValidatedAt || data.pickedUpAt;
  if (routeStart && data.estimatedRouteSeconds && data.estimatedRouteSeconds > 0) {
    const start = new Date(routeStart).getTime();
    if (Number.isFinite(start)) {
      return new Date(start + data.estimatedRouteSeconds * 1000).toISOString();
    }
  }
  return null;
}

function estimatedArrivalAt(data: TrackingShipmentData): string | null {
  return estimatedTrackingArrivalAt(data) || data.suggestedDeliveryAt;
}

export function calculateTrackingProgress(data: TrackingShipmentData): number {
  const status = normalizeTrackingStatus(data.status);
  if (TERMINAL_STATUSES.has(status)) return 1;
  if (PRE_PICKUP_STATUSES.has(status)) return 0;

  const routeStart = data.pickupValidatedAt || data.pickedUpAt;
  const startedAt = routeStart ? new Date(routeStart).getTime() : NaN;
  if (Number.isFinite(startedAt) && data.estimatedRouteSeconds && data.estimatedRouteSeconds > 0) {
    const ratio = (Date.now() - startedAt) / (data.estimatedRouteSeconds * 1000);
    return Math.min(0.92, Math.max(0.08, ratio));
  }
  const expectedValue = estimatedArrivalAt(data);
  const expectedAt = expectedValue ? new Date(expectedValue).getTime() : NaN;
  if (Number.isFinite(startedAt) && Number.isFinite(expectedAt) && expectedAt > startedAt) {
    const ratio = (Date.now() - startedAt) / (expectedAt - startedAt);
    return Math.min(0.92, Math.max(0.08, ratio));
  }
  return 0.58;
}

export function buildTrackingRoute(data: TrackingShipmentData): TrackingRoutePlan {
  const requestedDistance = data.distanceKm && data.distanceKm > 0 ? data.distanceKm : null;
  const angle = (hashText(data.shipmentId) % 360) * (Math.PI / 180);
  const originCity = knownCityPoint(data.origin);
  const destinationCity = knownCityPoint(data.destination);
  const destinationCityPoint = destinationCity ?? { lat: 6.2442, lng: -75.5812 };
  const maxPlausibleOriginDistanceKm = Math.max(60, (requestedDistance ?? 0) * 3);
  const pickupPoint = data.pickupPoint;
  const referenceCityPoint = originCity ?? destinationCity;
  const pickupReliable =
    pickupPoint != null &&
    (referenceCityPoint == null ||
      haversineKm(pickupPoint, referenceCityPoint) <= maxPlausibleOriginDistanceKm);

  let origin: TrackingPoint;
  if (originCity) {
    // La evidencia GPS del pickup es válida solo si está cerca de la ciudad
    // declarada en el origen; de lo contrario se usa la ciudad de la ruta.
    origin = pickupReliable ? pickupPoint : originCity;
  } else if (pickupPoint && pickupReliable) {
    origin = pickupPoint;
  } else if (destinationCity && requestedDistance != null && requestedDistance <= 50) {
    // Direcciones legacy de origen sin ciudad: si la ruta es corta y el destino
    // tiene ciudad conocida, ambos puntos pertenecen a esa misma ciudad.
    origin = { ...destinationCity };
  } else {
    origin = resolveTrackingPoint(data.origin, { lat: 4.711, lng: -74.0721 });
  }

  let destination = destinationCity ?? resolveTrackingPoint(data.destination, destinationCityPoint);
  let routeDistance = haversineKm(origin, destination);

  // Dos direcciones de la misma ciudad comparten coordenadas cuando no hay
  // geocodificación por dirección. Se separa el destino para que el recorrido
  // siga siendo visible y consistente en el mapa.
  if (routeDistance < 0.5) {
    const radius = requestedDistance ? Math.min(0.05, Math.max(0.005, requestedDistance / 200)) : 0.02;
    destination = {
      lat: destination.lat + Math.cos(angle) * radius,
      lng: destination.lng + Math.sin(angle) * radius,
    };
    routeDistance = haversineKm(origin, destination);
  }

  // La dirección del destino puede no incluir la ciudad y resolverse en un
  // punto lejano. Si la distancia calculada no es coherente con la distancia
  // registrada en el envío, se genera un destino visual a esa escala.
  if (requestedDistance && (routeDistance > requestedDistance * 3 || routeDistance < requestedDistance * 0.2)) {
    const latitudeRadians = (origin.lat * Math.PI) / 180;
    destination = {
      lat: origin.lat + (Math.cos(angle) * requestedDistance) / 111,
      lng:
        origin.lng +
        (Math.sin(angle) * requestedDistance) /
          Math.max(1, 111 * Math.cos(latitudeRadians)),
    };
    routeDistance = haversineKm(origin, destination);
  }

  const points = buildCurvedPoints(origin, destination);
  return {
    points,
    origin,
    destination,
    totalDistanceKm: requestedDistance ?? Math.max(1, Math.round(routeDistance * 1.15)),
  };
}

export function deriveTrackingRouteState(plan: TrackingRoutePlan, progress: number): TrackingRouteState {
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const { point, segmentIndex } = pointAlongRoute(plan.points, clampedProgress);
  const completed = [...plan.points.slice(0, segmentIndex + 1), point];
  const pending = [point, ...plan.points.slice(segmentIndex + 1)];
  return {
    completed,
    pending,
    driver: point,
    progress: clampedProgress,
  };
}

function formatEventTime(value: string | null | undefined): string {
  if (!value) return 'Pendiente';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Pendiente';
  return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

function eventDescription(event: ShipmentStatusHistoryItem, data: TrackingShipmentData): string {
  if (event.observation?.trim()) return event.observation.trim();
  const status = normalizeTrackingStatus(event.to_status);
  if (status === 'EN_PUJA') return 'Buscando un transportador para cubrir la ruta.';
  if (status === 'PENDIENTE_RECOGIDA') return `Paquete listo para recogida en ${data.origin}.`;
  if (status === 'EN_TRANSITO') return `El transportista inició el viaje hacia ${data.destination}.`;
  if (status === 'ENTREGADO') return 'Entrega confirmada por el receptor.';
  if (status === 'INCIDENTE') return 'Se reportó una novedad durante el recorrido.';
  if (status === 'NO_ENTREGADO') return 'No fue posible completar la entrega.';
  if (status === 'DEVOLUCION') return 'El receptor rechazó el paquete y se inició la devolución.';
  if (status === 'DEVOLUCION_EN_TRANSITO') return 'El transportador aceptó la devolución y el paquete va de regreso.';
  if (status === 'DEVOLUCION_RECIBIDA') return 'El remitente confirmó la recepción de la devolución.';
  return `Estado actualizado a ${trackingStatusLabel(status)}.`;
}

export function buildTrackingTimeline(data: TrackingShipmentData): TrackingTimelineEntry[] {
  const sorted = [...data.timelineEvents].sort(
    (left, right) => new Date(left.occurred_at).getTime() - new Date(right.occurred_at).getTime(),
  );
  const terminal = TERMINAL_STATUSES.has(normalizeTrackingStatus(data.status));
  const currentStatus = normalizeTrackingStatus(data.status);
  const entries: TrackingTimelineEntry[] = sorted.map((event, index) => {
    const status = normalizeTrackingStatus(event.to_status);
    const isLast = index === sorted.length - 1;
    return {
      id: event.id,
      label: TIMELINE_LABELS[status] || trackingStatusLabel(status),
      description: eventDescription(event, data),
      timeLabel: formatEventTime(event.occurred_at),
      state: isLast && !terminal ? 'current' : 'completed',
    };
  });

  if (entries.length === 0) {
    entries.push({
      id: 'tracking-created',
      label: 'Envío creado',
      description: `Ruta ${data.origin} → ${data.destination}`,
      timeLabel: '---',
      state: 'completed',
    });
  }

  if (entries.length > 0 && normalizeTrackingStatus(sorted[sorted.length - 1]?.to_status ?? '') !== currentStatus) {
    entries.push({
      id: 'tracking-current',
      label: trackingStatusLabel(currentStatus),
      description: eventDescription({ to_status: currentStatus } as ShipmentStatusHistoryItem, data),
      timeLabel: 'Ahora',
      state: terminal ? 'completed' : 'current',
    });
  }

  if (!terminal) {
    const arrivalAt = estimatedArrivalAt(data);
    entries.push({
      id: 'tracking-arrival',
      label: 'Llegada a destino',
      description: data.estimatedRouteSeconds
        ? `${data.destination}\nRecorrido estimado: ${formatEstimatedRouteSeconds(data.estimatedRouteSeconds)}`
        : data.destination,
      timeLabel: arrivalAt ? `~${formatEventTime(arrivalAt)}` : 'Pendiente',
      state: 'pending',
    });
    entries.push({
      id: 'tracking-delivery',
      label: 'Entrega confirmada',
      description: 'Esperando confirmación del receptor.',
      timeLabel: 'Pendiente',
      state: 'pending',
    });
  }

  return entries;
}

export function buildTrackingMapSnapshot(
  data: TrackingShipmentData,
  plan: TrackingRoutePlan,
  routeState: TrackingRouteState,
  speedKmh: number,
): TrackingMapSnapshot {
  return {
    lines: [
      {
        id: 'completed-glow',
        points: routeState.completed,
        color: '#6366f1',
        weight: 12,
        opacity: 0.2,
      },
      {
        id: 'completed',
        points: routeState.completed,
        color: '#6366f1',
        weight: 5,
        opacity: 0.9,
      },
      {
        id: 'pending',
        points: routeState.pending,
        color: '#06b6d4',
        weight: 4,
        opacity: 0.65,
        dashArray: '10 10',
      },
    ],
    markers: [
      {
        id: 'origin',
        kind: 'origin',
        position: plan.origin,
        title: 'Origen',
        description: `${data.origin}${data.pickedUpAt ? `\nRecogido: ${formatEventTime(data.pickedUpAt)}` : ''}`,
      },
      {
        id: 'destination',
        kind: 'destination',
        position: plan.destination,
        title: 'Destino',
        description: `${data.destination}${estimatedArrivalAt(data) ? `\nLlegada estimada: ${formatEventTime(estimatedArrivalAt(data))}` : ''}`,
      },
      {
        id: 'driver',
        kind: 'driver',
        position: routeState.driver,
        title: data.carrierName || 'Transportador',
        description: `${data.statusLabel}\nVelocidad: ${Math.round(speedKmh)} km/h`,
      },
    ],
    fitPoints: [plan.origin, plan.destination, routeState.driver],
  };
}

export interface TrackingEta {
  timeLabel: string;
  caption: string;
  distanceLabel: string;
  speedLabel: string;
  progressPercent: number;
  speedKmh: number;
}

export function buildTrackingEta(
  data: TrackingShipmentData,
  plan: TrackingRoutePlan,
  progress: number,
  speedKmh: number,
): TrackingEta {
  const terminal = TERMINAL_STATUSES.has(normalizeTrackingStatus(data.status));
  const pendingPickup = PRE_PICKUP_STATUSES.has(normalizeTrackingStatus(data.status));
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const remainingKm = Math.max(0, plan.totalDistanceKm * (1 - clampedProgress));

  if (terminal) {
    const completed = isTrackingDelivered(data.status);
    return {
      timeLabel: completed ? 'Entregado' : trackingStatusLabel(data.status),
      caption: completed ? 'entrega completada' : 'seguimiento finalizado',
      distanceLabel: '0 km restantes',
      speedLabel: '0 km/h',
      progressPercent: 100,
      speedKmh: 0,
    };
  }

  if (pendingPickup) {
    return {
      timeLabel: 'Pendiente',
      caption: 'recogida en origen',
      distanceLabel: `${Math.round(remainingKm)} km restantes`,
      speedLabel: '0 km/h',
      progressPercent: Math.round(clampedProgress * 100),
      speedKmh: 0,
    };
  }

  const arrivalAt = estimatedArrivalAt(data);
  const expectedAt = arrivalAt ? new Date(arrivalAt).getTime() : NaN;
  const expectedMinutes = Number.isFinite(expectedAt)
    ? Math.max(0, Math.round((expectedAt - Date.now()) / 60000))
    : 0;
  const routeStart = data.pickupValidatedAt || data.pickedUpAt;
  const startedAt = routeStart ? new Date(routeStart).getTime() : NaN;
  const hasEstimate = Boolean(data.estimatedRouteSeconds && data.estimatedRouteSeconds > 0);
  const estimatedRemainingMinutes = hasEstimate && Number.isFinite(startedAt)
    ? Math.max(0, Math.round((data.estimatedRouteSeconds! * 1000 - (Date.now() - startedAt)) / 60000))
    : expectedMinutes;
  const routeMinutes = Math.max(1, Math.round((remainingKm / Math.max(1, speedKmh)) * 60));
  const remainingMinutes = hasEstimate
    ? estimatedRemainingMinutes
    : (expectedMinutes > 0 ? expectedMinutes : routeMinutes);
  const hours = Math.floor(remainingMinutes / 60);
  const minutes = remainingMinutes % 60;

  return {
    timeLabel: hours > 0 ? `${hours}h ${minutes}min` : `${minutes}min`,
    caption: hasEstimate ? 'tiempo estimado restante' : 'tiempo restante',
    distanceLabel: `${Math.round(remainingKm)} km restantes`,
    speedLabel: `${Math.round(speedKmh)} km/h`,
    progressPercent: Math.round(clampedProgress * 100),
    speedKmh,
  };
}

export function mapShipmentToTracking(
  shipment: VisibleShipment,
  timelineEvents: ShipmentStatusHistoryItem[],
): TrackingShipmentData {
  const pickupLatitude = toFiniteNumber(shipment.pickup_latitude);
  const pickupLongitude = toFiniteNumber(shipment.pickup_longitude);
  return {
    shipmentId: shipment.id,
    code: shipment.code || shipment.id,
    status: normalizeTrackingStatus(shipment.status),
    statusLabel: trackingStatusLabel(shipment.status),
    origin: shipment.origin || 'Origen',
    destination: shipment.destination || 'Destino',
    carrierName: shipment.carrier_name || 'Transportador asignado',
    description: shipment.description || 'Envío sin descripción',
    weightKg: toFiniteNumber(shipment.weight_kg),
    distanceKm: toFiniteNumber(shipment.distancia_km),
    suggestedDeliveryAt: shipment.suggested_delivery_at || null,
    estimatedDeliveryAt: shipment.estimated_delivery_at || null,
    estimatedRouteSeconds: toFiniteNumber(shipment.estimated_route_seconds),
    actualDeliveryAt: shipment.actual_delivery_at || null,
    pickedUpAt: shipment.picked_up_at || null,
    pickupValidatedAt: shipment.pickup_validated_at || null,
    pickupPoint:
      pickupLatitude != null && pickupLongitude != null
        ? { lat: pickupLatitude, lng: pickupLongitude }
        : null,
    timelineEvents,
  };
}

export async function fetchTrackingShipment(
  session: AuthSession,
  shipmentId: string,
): Promise<TrackingShipmentData> {
  await recordTrackingQuery(session, shipmentId);
  const rows = await getVisibleShipments(
    session,
    undefined,
    undefined,
    undefined,
    shipmentId,
    true,
  );
  const shipment = Array.isArray(rows)
    ? rows.find(row => String(row.id) === String(shipmentId))
    : null;
  if (!shipment) throw new Error('No se encontró el envío solicitado o no tienes acceso a él.');

  const timeline = await getShipmentTimeline(session, shipment.id).catch(() => []);
  return mapShipmentToTracking(shipment, timeline);
}
