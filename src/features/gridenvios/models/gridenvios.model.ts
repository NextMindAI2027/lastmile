import type {
  ShipmentCardActionIcon,
  ShipmentListItemViewModel,
  ShipmentSearchFilters,
} from '../../../models/domain.model';

export interface GridEnviosViewModel {
  readonly page: 'gridenvios';
  filters: ShipmentSearchFilters;
  shipments: ShipmentListItemViewModel[];
  visibleCount: number;
}

export type GridFilterKey =
  | 'all'
  | 'transito'
  | 'entregado'
  | 'pendiente'
  | 'puja'
  | 'alerta';

export type GridCategory = Exclude<GridFilterKey, 'all'>;

export type GridSortKey =
  | 'default'
  | 'title-asc'
  | 'title-desc'
  | 'progress-desc'
  | 'progress-asc';

export type GridViewMode = 'grid' | 'list';
export type GridToastType = 'success' | 'info' | 'error';

export interface GridShipmentAction {
  label: string;
  icon: ShipmentCardActionIcon;
  primary: boolean;
}

/** Datos que consume cada tarjeta del grid de envíos. */
export interface GridShipmentViewModel {
  id: string;
  code: string;
  category: GridCategory;
  statusClass: GridCategory;
  emoji: string;
  gradient: string;
  route: [origin: string, destination: string];
  status: string;
  description: string;
  progressPercent: number;
  progressLabel: string;
  lastActivityLabel: string;
  transportLabel: string;
  priceLabel: string;
  createdAt: string;
  actions: GridShipmentAction[];
}

export interface GridEnviosLoadResult {
  shipments: GridShipmentViewModel[];
  source: 'api' | 'demo';
}

export const GRID_PAGE_SIZE = 8;

export const GRID_FILTER_TABS: ReadonlyArray<{
  filter: GridFilterKey;
  label: string;
  countId: string;
}> = [
  { filter: 'all', label: 'Todos', countId: 'countAll' },
  { filter: 'transito', label: '🚚 Tránsito', countId: 'countTransito' },
  { filter: 'entregado', label: '✅ Entregados', countId: 'countEntregado' },
  { filter: 'pendiente', label: '⏳ Pendientes', countId: 'countPendiente' },
  { filter: 'puja', label: '💰 Pujas', countId: 'countPuja' },
  { filter: 'alerta', label: '⚠️ Alertas', countId: 'countAlerta' },
];

export const GRID_SORT_OPTIONS: ReadonlyArray<{ value: GridSortKey; label: string }> = [
  { value: 'default', label: 'Orden original' },
  { value: 'title-asc', label: 'ID (A-Z)' },
  { value: 'title-desc', label: 'ID (Z-A)' },
  { value: 'progress-desc', label: 'Mayor progreso' },
  { value: 'progress-asc', label: 'Menor progreso' },
];
