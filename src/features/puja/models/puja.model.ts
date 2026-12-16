import type { EntityId, FreightBid } from '../../../models/domain.model';
import type { CarrierVehicleDetails, ShipmentBid } from '../../../services/auth';

export interface PujaViewModel {
  readonly page: 'puja';
  shipmentId: EntityId;
  bids: FreightBid[];
  sortBy: 'price' | 'deliveryTime' | 'rating';
}

/** Datos mínimos del envío que la vista de pujas recibe del dashboard. */
export type PujaShipmentContext = {
  shipmentId?: string;
  code?: string;
  status?: string;
  origin?: string;
  destination?: string;
  weight?: string;
  description?: string;
  declaredValue?: string;
  currency?: string;
  deliveryAt?: string | null;
  senderName?: string;
  senderEmail?: string;
  recipientName?: string;
  recipientEmail?: string;
  preferredCarrierId?: string | null;
};

export type PujaBid = {
  id: string;
  carrierId: string;
  name: string;
  price: number;
  deliveryLabel: string;
  deliveryRaw: string;
  dateLabel?: string;
  rating?: number;
  trips?: number;
  verified: boolean;
  insurance: string;
  note?: string;
  showNote: boolean;
  services: string[];
  avatar: 't1' | 't2' | 't3';
  rankingAvg?: number;
  rankingCount?: number;
};

export type PujaSortDirection = 'asc' | 'desc';

export type PujaPageProps = {
  embedded?: boolean;
  shipment?: PujaShipmentContext;
  onLoadBids?: (shipmentId: string) => Promise<ShipmentBid[]>;
  onLoadVehicles?: (bidId: string) => Promise<CarrierVehicleDetails[]>;
  onAcceptBid?: (bidId: string) => Promise<unknown>;
};

export type VehicleLoadState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export type { CarrierVehicleDetails, ShipmentBid };
