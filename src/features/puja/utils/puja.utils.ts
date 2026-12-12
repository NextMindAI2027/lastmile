import type { ShipmentBid } from '../../../services/auth';
import type { PujaBid } from '../models/puja.model';

export const PUJA_DELIVERY_TOLERANCE_MS = 5 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

export function initialsOf(name: string): string {
  const initials = String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();
  return initials || '?';
}

export function formatEstimatedDuration(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '---';
  const text = String(value).trim();
  if (!text || text === '---') return '---';
  if (!/\d/.test(text)) return text;
  if (/d[ií]as?|horas?|minutos?/i.test(text)) return text;
  const numeric = Number(text.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return text;
  return `${numeric} ${numeric === 1 ? 'hora' : 'horas'}`;
}

export function parseEstimatedDurationMs(value: string | null | undefined): number | null {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text || text === '---') return null;
  const pattern = /(\d+(?:[.,]\d+)?)\s*(d[ií]as?|horas?|minutos?)/g;
  let totalMs = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const amount = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(amount)) return null;
    matched = true;
    const unit = match[2];
    if (unit.startsWith('d')) totalMs += amount * 24 * 60 * 60 * 1000;
    else if (unit.startsWith('h')) totalMs += amount * 60 * 60 * 1000;
    else totalMs += amount * 60 * 1000;
  }
  return matched ? totalMs : null;
}

export function deliveryPromiseMatchesDesiredDate(
  deliveryValue: string | null | undefined,
  desiredValue: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!desiredValue) return true;
  const desiredAt = new Date(desiredValue).getTime();
  if (Number.isNaN(desiredAt)) return true;
  const durationMs = parseEstimatedDurationMs(deliveryValue);
  if (durationMs === null) return true;
  return Math.abs(now + durationMs - desiredAt) <= PUJA_DELIVERY_TOLERANCE_MS;
}

export function formatBidDate(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatPackageDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatPackageDateTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

export function formatPrice(price: number): string {
  return Number.isFinite(price) ? price.toLocaleString('es-CO') : '---';
}

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  camioneta: 'Camioneta',
  camion: 'Camión',
  tractomula: 'Tractomula',
  furgon: 'Furgón',
  moto: 'Moto',
  van: 'Van',
  otro: 'Otro',
};

export function formatVehicleType(value: string | null | undefined): string {
  if (!value) return String(value || 'Vehículo');
  return VEHICLE_TYPE_LABELS[value] || String(value || 'Vehículo');
}

export function formatCapacity(value: string | number | null | undefined): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '---';
  return `${numeric.toLocaleString('es-CO', { maximumFractionDigits: 2 })} kg`;
}

function insuranceLabel(services: string[]): string {
  return services.some(service => /seguro/i.test(service)) ? 'Incluido' : 'No incluido';
}

export function bidFromShipmentBid(bid: ShipmentBid, index: number): PujaBid {
  const services = Array.isArray(bid.servicios) ? bid.servicios : [];
  const name = bid.transportista_nombre || 'Transportista';
  const price = Number(bid.monto);
  const rawDelivery = bid.tiempo_entrega ?? '';
  const note = bid.nota ?? bid.note ?? '';
  return {
    id: String(bid.id),
    carrierId: String(bid.transportista_id || ''),
    name,
    price: Number.isFinite(price) ? price : 0,
    deliveryLabel: formatEstimatedDuration(rawDelivery),
    deliveryRaw: String(rawDelivery),
    dateLabel: formatBidDate(bid.created_at),
    verified: true,
    insurance: insuranceLabel(services),
    note,
    showNote: true,
    services,
    avatar: `t${(index % 3) + 1}` as PujaBid['avatar'],
    rankingAvg: Number(bid.rating_avg ?? 0),
    rankingCount: Number(bid.rating_count ?? 0),
  };
}

export const MOCK_PUJA_BIDS: PujaBid[] = [
  {
    id: '1',
    carrierId: 'mock-1',
    name: 'Transportes Rápidos S.A.S',
    price: 38000,
    deliveryLabel: '8 horas',
    deliveryRaw: '8 horas',
    dateLabel: '15/03/2025',
    rating: 4.8,
    trips: 234,
    verified: true,
    insurance: 'Hasta $3M',
    note: 'Incluye seguro hasta $3.000.000 y seguimiento en tiempo real',
    showNote: true,
    services: [],
    avatar: 't1',
    rankingAvg: 4.8,
    rankingCount: 18,
  },
  {
    id: '2',
    carrierId: 'mock-2',
    name: 'Logística Express',
    price: 42000,
    deliveryLabel: '6 horas',
    deliveryRaw: '6 horas',
    dateLabel: '15/03/2025',
    rating: 4.5,
    trips: 187,
    verified: true,
    insurance: 'No incluido',
    note: 'Sin seguro adicional — Entrega más rápida disponible',
    showNote: true,
    services: [],
    avatar: 't2',
    rankingAvg: 4.5,
    rankingCount: 12,
  },
  {
    id: '3',
    carrierId: 'mock-3',
    name: 'Envíos del Norte',
    price: 45000,
    deliveryLabel: '10 horas',
    deliveryRaw: '10 horas',
    dateLabel: '15/03/2025',
    rating: 4.2,
    trips: 89,
    verified: false,
    insurance: 'No incluido',
    showNote: false,
    services: [],
    avatar: 't3',
    rankingAvg: 4.2,
    rankingCount: 7,
  },
];
