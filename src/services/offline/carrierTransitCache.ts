import type { AuthSession, MyBid, VisibleShipment } from '../auth';

const CARRIER_TRANSIT_STATUSES = new Set(['EN_TRANSITO', 'DEVOLUCION', 'DEVOLUCION_EN_TRANSITO']);
const SHIPMENTS_STORAGE_PREFIX = 'entrega-chain.carrier-transit-shipments.v1';
const BIDS_STORAGE_PREFIX = 'entrega-chain.carrier-transit-bids.v1';

function normalizeStatus(value: unknown): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

export function isCarrierSession(session: AuthSession): boolean {
  return String(session.user?.role || '').trim().toLowerCase() === 'transportista';
}

export function isTransitStatus(value: unknown): boolean {
  return CARRIER_TRANSIT_STATUSES.has(normalizeStatus(value));
}

function storageKey(prefix: string, userId: string): string {
  return `${prefix}:${userId}`;
}

function readStoredArray<T>(prefix: string, userId: string): T[] | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(prefix, userId));
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function writeStoredArray<T>(prefix: string, userId: string, value: T[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(storageKey(prefix, userId), JSON.stringify(value));
  } catch {
    // localStorage puede estar bloqueado o lleno; la carga en línea sigue funcionando.
  }
}

export function readCarrierTransitShipments(userId: string): VisibleShipment[] | null {
  const parsed = readStoredArray<VisibleShipment>(SHIPMENTS_STORAGE_PREFIX, userId);
  if (parsed === null) return null;
  return parsed.filter(item => Boolean(item && typeof item === 'object' && typeof item.id === 'string'));
}

export function writeCarrierTransitShipments(userId: string, shipments: VisibleShipment[]): void {
  const transitShipments = shipments.filter(item => isTransitStatus(item.status));
  writeStoredArray(SHIPMENTS_STORAGE_PREFIX, userId, transitShipments);
}

export function readCarrierTransitBids(userId: string): MyBid[] | null {
  const parsed = readStoredArray<MyBid>(BIDS_STORAGE_PREFIX, userId);
  if (parsed === null) return null;
  return parsed.filter(item => Boolean(item && typeof item === 'object' && typeof item.shipment_id === 'string'));
}

export function writeCarrierTransitBids(userId: string, bids: MyBid[]): void {
  const transitBids = bids.filter(bid => (
    normalizeStatus(bid.status) === 'ACEPTADA' && isTransitStatus(bid.shipment_status)
  ));
  writeStoredArray(BIDS_STORAGE_PREFIX, userId, transitBids);
}

export function isBackendUnreachable(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const name = error && typeof error === 'object' && 'name' in error
    ? String((error as { name?: unknown }).name || '')
    : '';
  if (name === 'NetworkError' || name === 'TypeError') return true;
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return /\b(failed to fetch|fetch failed|networkerror|network request failed|load failed|offline)\b/.test(message);
}
