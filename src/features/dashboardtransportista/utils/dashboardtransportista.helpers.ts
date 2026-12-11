import type { MyBid, VisibleShipment } from '../../../services/auth';
import type { ShipmentNavigationDetail, SortState } from '../models/dashboardtransportista.model';

export const TRACKING_ROUTE_TOOLTIP = 'Haz clic para abrir el seguimiento del envío';
export const UNKNOWN_RECIPIENT = 'Sin destinatario';

const pad = (value: number) => String(value).padStart(2, '0');

export function formatDate(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  const totalMinutes = Math.max(0, Math.floor(Number(seconds) / 60));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  return parts.length ? parts.join(' ') : 'menos de 1 minuto';
}

export function parseEstimatedDuration(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = String(value).trim().toLowerCase();
  if (!text) return null;
  const daysMatch = text.match(/(\d+)\s*d[ií]as?/);
  const hoursMatch = text.match(/(\d+)\s*horas?/);
  const minutesMatch = text.match(/(\d+)\s*minutos?/);
  if (daysMatch || hoursMatch || minutesMatch) {
    const total =
      Number(daysMatch?.[1] || 0) * 86400
      + Number(hoursMatch?.[1] || 0) * 3600
      + Number(minutesMatch?.[1] || 0) * 60;
    return total > 0 ? total : null;
  }
  const numeric = Number(text.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric * 3600) : null;
}

export function formatDistance(km: string | number | null | undefined): string {
  if (km == null || km === '') return '---';
  const value = Number(km);
  if (!Number.isFinite(value)) return '---';
  return `${value.toLocaleString('es-CO')} km`;
}

export function formatMoney(amount: string | number | null | undefined, currency?: string | null): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '---';
  return `${currency || 'COP'} ${value.toLocaleString('es-CO')}`;
}

export function formatDeclaredValue(item: VisibleShipment): { text: string; empty: boolean } {
  const value = Number(item.declared_value);
  if (!Number.isFinite(value)) return { text: '---', empty: true };
  return {
    text: `${item.declared_value_currency || 'COP'} ${value.toLocaleString('es-CO')}`,
    empty: false,
  };
}

export function normalizeShipmentState(value: unknown): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

export function normalizeSearch(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

export function mergeShipments(available: VisibleShipment[], assigned: VisibleShipment[]): VisibleShipment[] {
  const seen = new Set<string>();
  return [...available, ...assigned].filter(item => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function uniqueStatuses(shipments: VisibleShipment[]): string[] {
  const seen = new Set<string>();
  const states: string[] = [];
  shipments.forEach(item => {
    const state = (item.status || '').trim();
    if (!state || seen.has(state)) return;
    seen.add(state);
    states.push(state);
  });
  return states.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function uniqueRecipients(shipments: VisibleShipment[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  shipments.forEach(item => {
    const name = (item.recipient_name || '').trim() || UNKNOWN_RECIPIENT;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    names.push(name);
  });
  return names.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function sortRows<T>(
  rows: T[],
  state: SortState<string>,
  accessor: (item: T) => string | number | null | undefined,
): T[] {
  const factor = state.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = accessor(a);
    const vb = accessor(b);
    const aEmpty = va == null || (typeof va === 'number' && Number.isNaN(va));
    const bEmpty = vb == null || (typeof vb === 'number' && Number.isNaN(vb));
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
    return String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' }) * factor;
  });
}

export function matchesShipmentSearch(item: VisibleShipment, searchQuery: string): boolean {
  const query = normalizeSearch(searchQuery);
  if (!query) return true;
  const text = normalizeSearch([
    item.code,
    item.origin,
    item.destination,
    item.description,
    item.recipient_name,
    item.status,
    item.weight_kg,
    item.distancia_km,
    item.declared_value,
    item.declared_value_currency,
    item.created_at,
    item.suggested_delivery_at,
    item.actual_delivery_at,
  ].join(' '));
  return text.includes(query);
}

export function matchesBidSearch(bid: MyBid, searchQuery: string): boolean {
  const query = normalizeSearch(searchQuery);
  if (!query) return true;
  const text = normalizeSearch([
    bid.shipment_code,
    bid.origin,
    bid.destination,
    bid.note,
    bid.status,
    bid.shipment_status,
    bid.amount,
    bid.currency,
    bid.created_at,
    bid.shipment_created_at,
  ].join(' '));
  return text.includes(query);
}

export function buildShipmentNavigationDetail(
  shipmentId: string,
  shipment?: VisibleShipment,
  bid?: MyBid,
): ShipmentNavigationDetail {
  return {
    shipmentId,
    code: shipment?.code || bid?.shipment_code || '',
    origin: shipment?.origin || bid?.origin || '',
    destination: shipment?.destination || bid?.destination || '',
    transport: shipment?.carrier_name || '',
    recipientName: shipment?.recipient_name || '',
    status: shipment?.status || bid?.shipment_status || '',
    createdAt: shipment?.created_at || bid?.shipment_created_at || null,
    suggestedDeliveryAt: shipment?.suggested_delivery_at || null,
    actualDeliveryAt: shipment?.actual_delivery_at || null,
  };
}

export function openShipmentTimeline(detail: ShipmentNavigationDetail): void {
  if (!detail.shipmentId) return;
  window.dispatchEvent(new CustomEvent('open-shipment-timeline', { detail }));
}

export function openShipmentTracking(detail: ShipmentNavigationDetail): void {
  if (!detail.shipmentId) return;
  window.dispatchEvent(new CustomEvent('open-shipment-tracking', { detail }));
}
