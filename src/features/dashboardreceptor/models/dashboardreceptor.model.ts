import type { DashboardSummary, ShipmentListItemViewModel } from '../../../models/domain.model';

export type ReceptorFilterKey = 'todos' | 'esperados' | 'transito' | 'firmar' | 'recibidos';

export type ReceptorSortKey =
  | 'created'
  | 'id'
  | 'sender'
  | 'route'
  | 'carrier'
  | 'freight'
  | 'payment'
  | 'delivery'
  | 'status';

/** Conteos que consume el NAV BAR del shell para el perfil receptor. */
export interface ReceptorShipmentSummary {
  todos: number;
  esperados: number;
  transito: number;
  firmar: number;
  recibidos: number;
}

export interface DashBoardReceptorViewModel {
  readonly page: 'dashboardreceptor';
  summary: DashboardSummary;
  shipments: ShipmentListItemViewModel[];
}
