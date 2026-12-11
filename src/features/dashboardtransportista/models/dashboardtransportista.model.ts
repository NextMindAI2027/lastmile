import type { MyBid, VisibleShipment } from '../../../services/auth';

export interface DashBoardTransportistaViewModel {
  page: string;
}

export type TransportistaListOrder = 'bids' | 'shipments';
export type TransportistaViewMode = 'list' | 'grid';
export type TransportistaNavFilter = 'all' | 'puja' | 'transito' | 'pendiente' | 'entregado' | 'alerta';
export type SortDirection = 'asc' | 'desc';

export type AvailableSortKey =
  | 'code'
  | 'created'
  | 'route'
  | 'distance'
  | 'weight'
  | 'value'
  | 'delivery';

export type BidSortKey =
  | 'code'
  | 'created'
  | 'route'
  | 'amount'
  | 'status'
  | 'bidDate'
  | 'desiredDelivery';

export interface SortState<Key extends string> {
  key: Key;
  dir: SortDirection;
}

export interface ShipmentNavigationDetail {
  shipmentId: string;
  code: string;
  origin: string;
  destination: string;
  transport: string;
  recipientName: string;
  status: string;
  createdAt: string | null;
  suggestedDeliveryAt: string | null;
  actualDeliveryAt: string | null;
}

export interface DeliverySummaryData {
  code: string;
  pickedUpAt: string | null;
  deliveredAt: string;
  elapsedSeconds: number | null;
  estimatedSeconds: number | null;
  differenceSeconds: number | null;
}

export interface DeliveryQrData {
  shipmentId: string;
  code: string;
  carrier: {
    id: string;
    nombre: string;
    correo: string;
  };
  recipientName: string;
  deliveredAt: string;
  payload: string;
}

export type TransportistaToastType = 'success' | 'error' | 'info';

export interface TransportistaToast {
  message: string;
  type: TransportistaToastType;
  visible: boolean;
}

export type TransportistaShipment = VisibleShipment;
export type TransportistaBid = MyBid;
