import type { DashboardSummary, ShipmentListItemViewModel } from '../../../models/domain.model';

export interface DashBoardRemitenteViewModel {
  readonly page: 'dashboardremitente';
  summary: DashboardSummary;
  shipments: ShipmentListItemViewModel[];
}

export type SenderFilterKey =
  | 'all'
  | 'puja'
  | 'recogida'
  | 'transito'
  | 'asignado'
  | 'preferente'
  | 'entregado'
  | 'alerta'
  | 'incidente'
  | 'no-entregado'
  | 'cancelada'
  | 'creado';

export type SenderSortKey =
  | 'created'
  | 'code'
  | 'route'
  | 'recipient'
  | 'status'
  | 'delivery'
  | 'bid';

export type SenderViewMode = 'list' | 'grid';
export type SenderActionType = 'primary' | 'default';

export interface SenderStatusPresentation {
  status: string;
  statusLabel: string;
  action: string;
  actionType: SenderActionType;
}

export interface SenderPackageViewModel {
  id: string;
  shipmentId: string;
  origin: string;
  carrierId: string | null;
  carrierName: string;
  senderName: string;
  senderEmail: string;
  recipientName: string;
  recipientNotRegistered: boolean;
  destination: string;
  description: string;
  status: string;
  statusLabel: string;
  serviceType: 'cargo' | 'package';
  serviceLabel: string;
  price: string;
  bidPrice: string;
  action: string;
  actionType: SenderActionType;
  statusCode: string;
  weight: number | null;
  deliveryAt: string | null;
  suggestedDeliveryAt: string | null;
  actualDeliveryAt: string | null;
  createdAt: string;
}

export interface SenderShipmentSummary {
  all: number;
  en_puja: number;
  recogida: number;
  asignado: number;
  preferente: number;
  en_transito: number;
  entregado: number;
  incidente: number;
  'no-entregado': number;
  devolucion: number;
  cancelada: number;
  alerta: number;
}

export const SENDER_VIEW_MODE_STORAGE_KEY = 'entrega-chain.sender-package-view';
export const SENDER_FILTER_STORAGE_KEY = 'entrega-chain.sender-package-filter';
export const SENDER_STATUS_POLL_MS = 15000;

export const SENDER_STATUS_UI: Record<string, SenderStatusPresentation> = {
  EN_PUJA: { status: 'en_puja', statusLabel: 'EN PUJA', action: 'Ver Pujas', actionType: 'primary' },
  PENDIENTE_RECOGIDA: { status: 'recogida', statusLabel: 'PENDIENTE RECOGIDA', action: 'Recogida', actionType: 'primary' },
  EN_TRANSITO: { status: 'en_transito', statusLabel: 'EN TRÁNSITO', action: '', actionType: 'default' },
  ASIGNADA: { status: 'asignado', statusLabel: 'ASIGNADA', action: 'Ver QR', actionType: 'default' },
  ASIGNADA_PREFERENTE: { status: 'preferente', statusLabel: 'ASIGNADA PREF.', action: 'Ver QR', actionType: 'default' },
  ENTREGADO: { status: 'entregado', statusLabel: 'ENTREGADO', action: 'Ver Recibo', actionType: 'default' },
  DEVOLUCION: { status: 'devolucion', statusLabel: 'DEVOLUCIÓN', action: 'Detalles', actionType: 'default' },
  DEVOLUCION_EN_TRANSITO: { status: 'devolucion_en_transito', statusLabel: 'DEVOLUCIÓN EN TRÁNSITO', action: 'Recibir Devolución', actionType: 'primary' },
  DEVOLUCION_RECIBIDA: { status: 'devolucion_recibida', statusLabel: 'DEVOLUCIÓN RECIBIDA', action: 'Cerrar Envío', actionType: 'primary' },
  INCIDENTE: { status: 'incidente', statusLabel: 'INCIDENTE', action: 'Detalles', actionType: 'default' },
  NO_ENTREGADO: { status: 'no-entregado', statusLabel: 'NO ENTREGADO', action: 'Detalles', actionType: 'default' },
  CANCELADA: { status: 'cancelada', statusLabel: 'CANCELADA', action: 'Detalles', actionType: 'default' },
};

export const SENDER_STATUS_UI_DEFAULT: SenderStatusPresentation = {
  status: 'creado',
  statusLabel: 'SIN ESTADO',
  action: 'Detalles',
  actionType: 'default',
};

export const SENDER_FILTER_MAP: Record<SenderFilterKey, readonly string[]> = {
  all: ['en_puja', 'recogida', 'en_transito', 'asignado', 'preferente', 'entregado', 'devolucion', 'devolucion_en_transito', 'devolucion_recibida', 'incidente', 'no-entregado', 'cancelada', 'creado'],
  puja: ['en_puja'],
  recogida: ['recogida'],
  transito: ['en_transito', 'devolucion', 'devolucion_en_transito'],
  asignado: ['asignado'],
  preferente: ['preferente'],
  entregado: ['entregado', 'devolucion_recibida'],
  alerta: ['incidente', 'no-entregado', 'devolucion', 'cancelada'],
  incidente: ['incidente'],
  'no-entregado': ['no-entregado'],
  cancelada: ['cancelada'],
  creado: ['creado'],
};

export const SENDER_NAV_FILTER_MAP: Record<string, SenderFilterKey> = {
  all: 'all',
  transito: 'transito',
  pendiente: 'recogida',
  recogida: 'recogida',
  puja: 'puja',
  entregado: 'entregado',
  alerta: 'alerta',
};

export const SENDER_FILTER_TABS: ReadonlyArray<{
  filter: SenderFilterKey;
  label: string;
  countKey: keyof SenderShipmentSummary;
}> = [
  { filter: 'all', label: 'Todos', countKey: 'all' },
  { filter: 'puja', label: 'En Puja', countKey: 'en_puja' },
  { filter: 'recogida', label: 'Recogida', countKey: 'recogida' },
  { filter: 'asignado', label: 'Asignado', countKey: 'asignado' },
  { filter: 'preferente', label: 'Preferentes', countKey: 'preferente' },
  { filter: 'transito', label: 'En Tránsito', countKey: 'en_transito' },
  { filter: 'entregado', label: 'Entregados', countKey: 'entregado' },
  { filter: 'alerta', label: 'Alertas', countKey: 'alerta' },
];

export const SENDER_SORT_OPTIONS: ReadonlyArray<{ value: SenderSortKey; label: string }> = [
  { value: 'created', label: 'Fecha de Creación' },
  { value: 'code', label: 'ID' },
  { value: 'route', label: 'Ruta' },
  { value: 'recipient', label: 'Destinatario' },
  { value: 'status', label: 'Estado' },
  { value: 'delivery', label: 'Fecha de Entrega' },
  { value: 'bid', label: 'Puja' },
];

export const SENDER_SORT_COLUMNS: ReadonlyArray<{ key: SenderSortKey; label: string }> = [
  { key: 'code', label: 'ID' },
  { key: 'created', label: 'Creación' },
  { key: 'route', label: 'Ruta' },
  { key: 'recipient', label: 'Destinatario' },
  { key: 'status', label: 'Estado' },
  { key: 'delivery', label: 'Fecha de Entrega' },
  { key: 'bid', label: 'Puja' },
];
