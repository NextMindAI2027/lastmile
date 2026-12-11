import type { VisibleShipment } from '../../../services/auth';
import type { ReceptorFilterKey, ReceptorSortKey } from '../models/dashboardreceptor.model';

export interface ReceptorStatusUi {
  className: string;
  label: string;
  progress: number;
}

export const RECEPTOR_STATUS_UI: Record<string, ReceptorStatusUi> = {
  EN_PUJA: { className: 'en_puja', label: 'EN PUJA', progress: 15 },
  PENDIENTE_RECOGIDA: { className: 'asignado', label: 'PENDIENTE RECOGIDA', progress: 25 },
  ASIGNADA: { className: 'asignado', label: 'ASIGNADA', progress: 20 },
  ASIGNADA_PREFERENTE: { className: 'asignado', label: 'ASIGNADA PREFERENTE', progress: 20 },
  EN_TRANSITO: { className: 'en_transito', label: 'EN TRÁNSITO', progress: 65 },
  DEVOLUCION: { className: 'no-entregado', label: 'DEVOLUCIÓN', progress: 65 },
  DEVOLUCION_EN_TRANSITO: { className: 'en_transito', label: 'DEVOLUCIÓN EN TRÁNSITO', progress: 80 },
  DEVOLUCION_RECIBIDA: { className: 'no-entregado', label: 'DEVOLUCIÓN RECIBIDA', progress: 100 },
  INCIDENTE: { className: 'incidente', label: 'INCIDENTE', progress: 65 },
  NO_ENTREGADO: { className: 'no-entregado', label: 'NO ENTREGADO', progress: 65 },
  ENTREGADO: { className: 'entregado', label: 'ENTREGADO', progress: 100 },
  CANCELADA: { className: 'cancelada', label: 'CANCELADA', progress: 0 },
};

export const RECEPTOR_STATUS_DEFAULT: ReceptorStatusUi = {
  className: 'creado',
  label: 'SIN ESTADO',
  progress: 10,
};

export const RECEPTOR_CLOSED_STATES = new Set(['ENTREGADO', 'DEVOLUCION_RECIBIDA', 'CANCELADA']);

export const RECEPTOR_VISIBLE_STATUSES = new Set([
  'EN_TRANSITO',
  'DEVOLUCION',
  'DEVOLUCION_EN_TRANSITO',
  'DEVOLUCION_RECIBIDA',
  'INCIDENTE',
  'NO_ENTREGADO',
  'ENTREGADO',
]);

const RECEPTOR_STATUS_ORDER: Record<string, number> = {
  INCIDENTE: 0,
  NO_ENTREGADO: 0,
  DEVOLUCION: 0,
  EN_TRANSITO: 1,
  DEVOLUCION_EN_TRANSITO: 1,
  ENTREGADO: 2,
  DEVOLUCION_RECIBIDA: 3,
};

export const RECEPTOR_FILTERS: Record<ReceptorFilterKey, { empty: string }> = {
  todos: { empty: 'No tienes envíos en tránsito o entregados.' },
  esperados: { empty: 'No tienes envíos en tránsito.' },
  transito: { empty: 'No tienes envíos en tránsito.' },
  firmar: { empty: 'No tienes envíos en tránsito.' },
  recibidos: { empty: 'No tienes envíos entregados este mes.' },
};

export const RECEPTOR_SORT_OPTIONS: Array<{ value: ReceptorSortKey; label: string }> = [
  { value: 'created', label: 'Creado' },
  { value: 'id', label: 'ID' },
  { value: 'sender', label: 'Remitente' },
  { value: 'route', label: 'Ruta' },
  { value: 'carrier', label: 'Transportador' },
  { value: 'freight', label: 'Valor flete' },
  { value: 'payment', label: 'Forma pago' },
  { value: 'delivery', label: 'Llegada estimada' },
  { value: 'status', label: 'Proceso del envío' },
];

export function receptorStatusMeta(status: string): ReceptorStatusUi {
  return RECEPTOR_STATUS_UI[status] || RECEPTOR_STATUS_DEFAULT;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatReceptorDate(value?: string | null): string {
  if (!value) return 'Sin estimar';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin estimar';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatReceptorMoney(amount: unknown, currency?: string | null): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: currency || 'COP',
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `$${value.toLocaleString('es-CO')}`;
  }
}

export function receptorPaymentLabel(shipment: VisibleShipment): string {
  const timing = {
    contra_entrega: 'Contra entrega',
    pago_recogida: 'Pago en recogida',
  }[String(shipment.payment_timing || '').trim().toLowerCase()];
  const methodValue = String(shipment.payment_method || '').trim().toLowerCase();
  const method = {
    efectivo: 'Efectivo',
    transferencia: 'Transferencia',
  }[methodValue];
  const provider = String(shipment.payment_provider || '').trim();
  const providerLabel = provider
    ? provider.charAt(0).toUpperCase() + provider.slice(1)
    : '';
  const methodLabel = method === 'Transferencia' && providerLabel
    ? `${method} · ${providerLabel}`
    : method;
  return [timing, methodLabel].filter(Boolean).join(' · ') || 'No registrada';
}

export function receptorFreight(shipment: VisibleShipment): string {
  const raw = shipment.accepted_value != null ? shipment.accepted_value : shipment.declared_value;
  const amount = Number(raw);
  if (!Number.isFinite(amount)) return '—';
  return formatReceptorMoney(amount, shipment.declared_value_currency || 'COP');
}

export function isReceptorSameMonth(value: string | null | undefined, reference: Date): boolean {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return false;
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
}

export function isReceptorActive(shipment: VisibleShipment): boolean {
  return !RECEPTOR_CLOSED_STATES.has(shipment.status);
}

export function matchesReceptorFilter(shipment: VisibleShipment, filter: ReceptorFilterKey): boolean {
  switch (filter) {
    case 'todos':
      return true;
    case 'transito':
      return shipment.status === 'EN_TRANSITO'
        || shipment.status === 'DEVOLUCION'
        || shipment.status === 'DEVOLUCION_EN_TRANSITO';
    case 'firmar':
      return shipment.status === 'EN_TRANSITO';
    case 'recibidos':
      return shipment.status === 'ENTREGADO' && isReceptorSameMonth(shipment.actual_delivery_at, new Date());
    case 'esperados':
    default:
      return isReceptorActive(shipment);
  }
}

export function normalizeReceptorSearch(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

export function matchesReceptorSearch(shipment: VisibleShipment, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const text = normalizeReceptorSearch([
    shipment.code,
    shipment.origin,
    shipment.destination,
    shipment.sender_name,
    shipment.carrier_name,
    shipment.recipient_name,
    shipment.description,
    shipment.status,
    shipment.weight_kg,
    shipment.distancia_km,
    shipment.created_at,
    shipment.suggested_delivery_at,
    shipment.actual_delivery_at,
    shipment.accepted_value,
    receptorFreight(shipment),
    receptorPaymentLabel(shipment),
  ].join(' '));
  return text.includes(normalizedQuery);
}

export function receptorSortValue(shipment: VisibleShipment, sortKey: ReceptorSortKey): string | number {
  switch (sortKey) {
    case 'id':
      return String(shipment.code || '');
    case 'sender':
      return String(shipment.sender_name || '');
    case 'route':
      return `${shipment.origin || ''} ${shipment.destination || ''}`.toLocaleLowerCase('es');
    case 'carrier':
      return String(shipment.carrier_name || '');
    case 'freight': {
      const raw = shipment.accepted_value != null ? shipment.accepted_value : shipment.declared_value;
      const value = Number(raw);
      return Number.isFinite(value) ? value : -1;
    }
    case 'payment':
      return receptorPaymentLabel(shipment);
    case 'delivery': {
      const value = shipment.suggested_delivery_at ? new Date(shipment.suggested_delivery_at).getTime() : 0;
      return Number.isNaN(value) ? 0 : value;
    }
    case 'status':
      return RECEPTOR_STATUS_ORDER[shipment.status] ?? 99;
    case 'created':
    default: {
      const value = shipment.created_at ? new Date(shipment.created_at).getTime() : 0;
      return Number.isNaN(value) ? 0 : value;
    }
  }
}

export function receptorNavigationDetail(shipment: VisibleShipment) {
  return {
    shipmentId: shipment.id,
    code: shipment.code,
    origin: shipment.origin,
    destination: shipment.destination,
    transport: shipment.carrier_name,
    recipientName: shipment.recipient_name,
    status: shipment.status,
    createdAt: shipment.created_at,
    suggestedDeliveryAt: shipment.suggested_delivery_at,
    actualDeliveryAt: shipment.actual_delivery_at,
  };
}
