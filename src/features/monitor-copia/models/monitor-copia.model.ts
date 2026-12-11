import type { ShipmentListItemViewModel, ShipmentSearchFilters } from '../../../models/domain.model';

export interface MonitorCopiaViewModel {
  readonly page: 'monitor-copia';
  filters: ShipmentSearchFilters;
  shipments: ShipmentListItemViewModel[];
  visibleCount: number;
}
