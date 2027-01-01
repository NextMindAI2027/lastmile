import type { VisibleShipment } from '../../../services/auth';
import type { PanelAdminView, PanelAdminViewMeta } from '../models/paneladmin.model';

export const VIEW_META: Record<PanelAdminView, PanelAdminViewMeta> = {
  'standard-metrics': {
    title: 'Métricas Estándar',
    subtitle: 'Indicadores operativos, de confianza y experiencia de última milla',
  },
  'incident-support': {
    title: 'Apoyo incidente',
    subtitle: 'Evalúa incidentes y activa planes de recogida de apoyo',
  },
  support: {
    title: 'Soporte',
    subtitle: 'Gestiona el correo de soporte, los tickets por usuario y las soluciones enviadas',
  },
  'geoeasy-test': {
    title: 'GeoEasy',
    subtitle: 'Pruebas manuales de geocodificación, geocercas y validación de ubicaciones',
  },
  alarms: {
    title: 'Alarmas',
    subtitle: 'Alarmas del sistema generadas durante el proceso de envío',
  },
  metrics: {
    title: '📈 Métricas',
    subtitle: 'Análisis de transiciones, tiempos, entregas y calificaciones',
  },
  dashboard: {
    title: '📊 Dashboard',
    subtitle: 'Métricas globales del sistema en tiempo real',
  },
  users: {
    title: '👥 Usuarios',
    subtitle: 'Usuarios registrados en la plataforma',
  },
  'blocked-carriers': {
    title: '🚚 Transportadores bloqueados',
    subtitle: 'Desbloquea transportadores para que puedan volver a pujar por envíos',
  },
  packages: {
    title: '📦 Paquetes',
    subtitle: 'Envíos registrados y su estado actual',
  },
  charges: {
    title: '💳 Cobros',
    subtitle: 'Gestión y administración de cobros liquidados por envío',
  },
  finance: {
    title: '📊 Liquidación y Recaudo',
    subtitle: 'Resumen de comisiones, tarifas, cartera pendiente y nivel de recaudo',
  },
  routes: {
    title: 'Rutas',
    subtitle: 'Rutas de envío con múltiples destinatarios y paquetes',
  },
  transactions: {
    title: '🔗 Transacciones',
    subtitle: 'Eventos persistidos en event_store',
  },
  nodes: {
    title: '⛓️ Nodos',
    subtitle: 'Nodos de la red (usuarios con bc_node_id)',
  },
  'version-history': {
    title: 'Historial de versiones',
    subtitle: 'Versiones generadas y cambios registrados en la base de datos',
  },
  settings: {
    title: '⚙️ Configuración',
    subtitle: 'Emailing, variables globales, menú y base de datos del sistema',
  },
  chatbot: {
    title: '🤖 Ayuda · Proceso de Envío',
    subtitle: 'Preguntas y respuestas del chatbot por paso, transición y dashboard',
  },
  'design-flowchart': {
    title: '🎨 Diseño · Flujograma',
    subtitle: 'Flujograma del proceso y formulario asociado a cada paso',
  },
  'design-architecture': {
    title: '🎨 Diseño · Arquitectura',
    subtitle: 'Capas y componentes que conforman la arquitectura del sistema',
  },
  'design-sequence': {
    title: '🎨 Diseño · Secuencia',
    subtitle: 'Interacciones del proceso y código de la función que las implementa',
  },
};

const ROLE_LABELS: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
  administrador: 'Administrador',
  admin: 'Administrador',
};

const ROLE_ICONS: Record<string, string> = {
  remitente: '👤',
  transportista: '🚚',
  receptor: '🏠',
  administrador: '🛡️',
  admin: '🛡️',
};

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'En puja',
  ASIGNADA: 'Asignada',
  ASIGNADA_PREFERENTE: 'Asignada preferente',
  PENDIENTE_RECOGIDA: 'Pendiente recogida',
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

/**
 * Ciclo de vida completo de un envío (alineado con los estados que persiste
 * el backend y con los que consumen los dashboards por rol).
 */
export const PACKAGE_STATUS_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'EN_PUJA', label: 'En puja' },
  { value: 'ASIGNADA', label: 'Asignada' },
  { value: 'ASIGNADA_PREFERENTE', label: 'Asignada preferente' },
  { value: 'PENDIENTE_RECOGIDA', label: 'Pendiente recogida' },
  { value: 'EN_TRANSITO', label: 'En tránsito' },
  { value: 'INCIDENTE', label: 'Incidente' },
  { value: 'NO_ENTREGADO', label: 'No entregado' },
  { value: 'DEVOLUCION', label: 'Devolución' },
  { value: 'DEVOLUCION_EN_TRANSITO', label: 'Devolución en tránsito' },
  { value: 'DEVOLUCION_RECIBIDA', label: 'Devolución recibida' },
  { value: 'ENTREGADO', label: 'Entregado' },
  { value: 'CERRADO', label: 'Cerrado' },
  { value: 'CANCELADA', label: 'Cancelada' },
  { value: 'VENCIDO', label: 'Vencido' },
] as const;

/**
 * Opciones del filtro de paquetes: incluye el catálogo completo y agrega
 * cualquier estado no catalogado que venga en los datos para no ocultarlo.
 */
export function buildPackageStatusOptions(statuses: ReadonlyArray<string | null | undefined>) {
  const known = new Set<string>(PACKAGE_STATUS_OPTIONS.map(option => option.value));
  const extras = Array.from(
    new Set(
      statuses
        .map(status => String(status || '').trim())
        .filter(status => status && !known.has(status)),
    ),
  ).sort((a, b) => statusLabel(a).localeCompare(statusLabel(b), 'es'));

  return [
    ...PACKAGE_STATUS_OPTIONS,
    ...extras.map(status => ({ value: status, label: statusLabel(status) })),
  ];
}

export const RANGE_OPTIONS = [
  { days: 7, value: '7d', label: '7D' },
  { days: 30, value: '30d', label: '30D' },
  { days: 90, value: '90d', label: '90D' },
] as const;

export const TRACKING_ROUTE_TOOLTIP = 'Haz clic para abrir el seguimiento del envío';

export interface ShipmentNavigationDetail {
  shipmentId?: string;
  code?: string;
  origin?: string;
  destination?: string;
  transport?: string | null;
  recipientName?: string | null;
  status?: string;
  createdAt?: string | null;
  suggestedDeliveryAt?: string | null;
  actualDeliveryAt?: string | null;
}

export function formatNumber(value: unknown): string {
  return new Intl.NumberFormat('es-CO').format(Number(value) || 0);
}

export function formatDate(value: string | null | undefined): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatMoney(value: unknown, currency = 'COP'): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: currency || 'COP',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `$${formatNumber(amount)}`;
  }
}

export function initialsOf(name: string | null | undefined): string {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] || '')
    .join('')
    .toUpperCase() || 'US';
}

export function roleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[String(role || '').toLowerCase()] || String(role || '—');
}

export function roleIcon(role: string | null | undefined): string {
  return ROLE_ICONS[String(role || '').toLowerCase()] || '👤';
}

export function roleClass(role: string | null | undefined): string {
  const normalized = String(role || '').toLowerCase();
  if (normalized === 'transportista') return 'transportista';
  if (normalized === 'receptor') return 'receptor';
  if (normalized === 'administrador' || normalized === 'admin') return 'validador';
  return 'remitente';
}

export function statusLabel(status: string | null | undefined): string {
  const normalized = String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!normalized) return '—';
  const label = STATUS_LABELS[normalized];
  if (label) return label;
  return normalized
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, letter => letter.toUpperCase());
}

export function statusClass(status: string | null | undefined): string {
  const normalized = String(status || '').trim().toUpperCase();
  if (normalized === 'ENTREGADO' || normalized === 'DEVOLUCION_RECIBIDA' || normalized === 'CERRADO') return 'entregado';
  if (normalized === 'DEVOLUCION') return 'cancelada';
  if (normalized === 'DEVOLUCION_EN_TRANSITO' || normalized === 'EN_TRANSITO') return 'transito';
  if (normalized === 'EN_PUJA') return 'puja';
  if (normalized === 'CANCELADA' || normalized === 'INCIDENTE' || normalized === 'NO_ENTREGADO') return 'cancelada';
  if (normalized === 'PENDIENTE_RECOGIDA' || normalized === 'ASIGNADA' || normalized === 'ASIGNADA_PREFERENTE') return 'pendiente';
  return 'neutral';
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const csvCell = (value: unknown): string => `"${String(value ?? '').replace(/"/g, '""')}"`;

const csvRows = (rows: unknown[][]): string => rows.map(row => row.map(csvCell).join(',')).join('\r\n');

export function downloadCsv(name: string, rows: unknown[][]): void {
  const blob = new Blob([`\uFEFF${csvRows(rows)}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function dispatchShipmentTracking(detail: ShipmentNavigationDetail): void {
  if (!detail.shipmentId) return;
  window.dispatchEvent(new CustomEvent('open-shipment-tracking', { detail }));
}

export function shipmentTrackingDetail(shipment: VisibleShipment): ShipmentNavigationDetail {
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
