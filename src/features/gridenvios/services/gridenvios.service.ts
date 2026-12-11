import {
  getVisibleShipments,
  type AuthSession,
  type VisibleShipment,
} from '../../../services/auth';
import { DEMO_GRID_SHIPMENTS } from '../data/demoShipments';
import type {
  GridCategory,
  GridEnviosLoadResult,
  GridEnviosViewModel,
  GridShipmentAction,
  GridShipmentViewModel,
} from '../models/gridenvios.model';

interface GridPresentation {
  category: GridCategory;
  status: string;
  emoji: string;
  gradient: string;
  progressPercent: number;
  progressLabel: string;
  actions: GridShipmentAction[];
}

const TRANSITO_ACTIONS: GridShipmentAction[] = [
  { label: 'Timeline', icon: 'timeline', primary: false },
  { label: 'Ver mapa', icon: 'map', primary: true },
];

const ENTREGADO_ACTIONS: GridShipmentAction[] = [
  { label: 'Ver recibo', icon: 'file', primary: false },
  { label: 'Calificar', icon: 'star', primary: true },
];

const PUJA_ACTIONS: GridShipmentAction[] = [
  { label: 'Ver pujas', icon: 'eye', primary: true },
];

const PENDIENTE_ACTIONS: GridShipmentAction[] = [
  { label: 'Detalles', icon: 'info', primary: false },
  { label: 'Contactar', icon: 'chat', primary: true },
];

const ALERTA_ACTIONS: GridShipmentAction[] = [
  { label: 'Contactar', icon: 'phone', primary: false },
  { label: 'Reportar', icon: 'alert', primary: true },
];

const PRESENTATION_BY_CATEGORY: Record<GridCategory, GridPresentation> = {
  transito: {
    category: 'transito',
    status: 'EN TRÁNSITO',
    emoji: '📦',
    gradient: 'linear-gradient(135deg, #10b981, #06b6d4)',
    progressPercent: 65,
    progressLabel: 'Progreso',
    actions: TRANSITO_ACTIONS,
  },
  entregado: {
    category: 'entregado',
    status: 'ENTREGADO',
    emoji: '✅',
    gradient: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
    progressPercent: 100,
    progressLabel: 'Completado',
    actions: ENTREGADO_ACTIONS,
  },
  puja: {
    category: 'puja',
    status: 'EN PUJA',
    emoji: '💰',
    gradient: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    progressPercent: 58,
    progressLabel: 'Tiempo puja',
    actions: PUJA_ACTIONS,
  },
  pendiente: {
    category: 'pendiente',
    status: 'ASIGNADO',
    emoji: '⏳',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)',
    progressPercent: 15,
    progressLabel: 'Esperando',
    actions: PENDIENTE_ACTIONS,
  },
  alerta: {
    category: 'alerta',
    status: 'RETARDADO',
    emoji: '⚠️',
    gradient: 'linear-gradient(135deg, #ef4444, #f59e0b)',
    progressPercent: 35,
    progressLabel: 'Progreso',
    actions: ALERTA_ACTIONS,
  },
};

const CATEGORY_BY_STATUS: Record<string, GridCategory> = {
  EN_PUJA: 'puja',
  PENDIENTE: 'pendiente',
  PENDIENTE_RECOGIDA: 'pendiente',
  PENDIENTE_DE_RECOGIDA: 'pendiente',
  ASIGNADA: 'pendiente',
  ASIGNADA_PREFERENTE: 'pendiente',
  ASIGNADO: 'pendiente',
  CREADO: 'pendiente',
  CREADA: 'pendiente',
  EN_TRANSITO: 'transito',
  DEVOLUCION: 'transito',
  DEVOLUCION_EN_TRANSITO: 'transito',
  DEVOLUCION_RECIBIDA: 'entregado',
  ENTREGADO: 'entregado',
  CERRADO: 'entregado',
  INCIDENTE: 'alerta',
  NO_ENTREGADO: 'alerta',
  CANCELADA: 'alerta',
  CANCELADO: 'alerta',
  RETRASADO: 'alerta',
};

const STATUS_LABEL_BY_STATUS: Record<string, string> = {
  EN_PUJA: 'EN PUJA',
  PENDIENTE: 'PENDIENTE',
  PENDIENTE_RECOGIDA: 'PENDIENTE RECOGIDA',
  PENDIENTE_DE_RECOGIDA: 'PENDIENTE RECOGIDA',
  ASIGNADA: 'ASIGNADO',
  ASIGNADA_PREFERENTE: 'ASIGNADO PREFERENTE',
  ASIGNADO: 'ASIGNADO',
  CREADO: 'CREADO',
  CREADA: 'CREADA',
  EN_TRANSITO: 'EN TRÁNSITO',
  DEVOLUCION: 'DEVOLUCIÓN',
  DEVOLUCION_EN_TRANSITO: 'DEVOLUCIÓN EN TRÁNSITO',
  DEVOLUCION_RECIBIDA: 'DEVOLUCIÓN RECIBIDA',
  ENTREGADO: 'ENTREGADO',
  CERRADO: 'CERRADO',
  INCIDENTE: 'INCIDENTE',
  NO_ENTREGADO: 'NO ENTREGADO',
  CANCELADA: 'CANCELADA',
  CANCELADO: 'CANCELADO',
  RETRASADO: 'RETARDADO',
};

function normalizeStatus(value: string | null | undefined): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

function formatMoney(value: string | number | null | undefined): string {
  if (value == null || value === '') return '---';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '---';
  return `$ ${amount.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
}

function relativeTime(value: string | null | undefined): string {
  if (!value) return 'Sin actividad';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin actividad';

  const diffMs = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes}min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `Hace ${days}d`;

  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function priceFor(shipment: VisibleShipment): string {
  return formatMoney(
    shipment.accepted_value != null
      ? shipment.accepted_value
      : shipment.declared_value,
  );
}

/** Convierte un envío de la API al modelo de tarjeta del grid. */
export function mapGridShipment(shipment: VisibleShipment): GridShipmentViewModel {
  const statusKey = normalizeStatus(shipment.status);
  const category = CATEGORY_BY_STATUS[statusKey] || 'pendiente';
  const base = PRESENTATION_BY_CATEGORY[category];
  const activityAt = shipment.actual_delivery_at
    || shipment.picked_up_at
    || shipment.created_at;

  return {
    id: String(shipment.id),
    code: shipment.code || `#${shipment.id}`,
    category,
    statusClass: category,
    emoji: base.emoji,
    gradient: base.gradient,
    route: [
      shipment.origin || 'Origen',
      shipment.destination || 'Destino',
    ],
    status: STATUS_LABEL_BY_STATUS[statusKey] || base.status,
    description: shipment.description || 'Sin descripción',
    progressPercent: category === 'entregado' ? 100 : base.progressPercent,
    progressLabel: base.progressLabel,
    lastActivityLabel: relativeTime(activityAt),
    transportLabel: shipment.carrier_name?.trim() || 'Sin asignar',
    priceLabel: priceFor(shipment),
    createdAt: shipment.created_at,
    actions: base.actions,
  };
}

function isAuthenticated(session: AuthSession | null): session is AuthSession {
  return Boolean(session?.access_token);
}

export const gridenviosService = {
  getPage(): Pick<GridEnviosViewModel, 'page'> {
    return { page: 'gridenvios' };
  },

  /** Carga los envíos visibles; sin sesión mantiene el contenido de demostración. */
  async loadShipments(session: AuthSession | null): Promise<GridEnviosLoadResult> {
    if (!isAuthenticated(session)) {
      return { shipments: DEMO_GRID_SHIPMENTS, source: 'demo' };
    }

    const rows = await getVisibleShipments(session);
    return {
      shipments: Array.isArray(rows) ? rows.map(mapGridShipment) : [],
      source: 'api',
    };
  },
};
