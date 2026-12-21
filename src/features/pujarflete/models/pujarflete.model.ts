import type { FreightBidFormData } from '../../../models/domain.model';

export interface PujarFleteViewModel extends FreightBidFormData {
  readonly page: 'pujarflete';
}

/** Datos mínimos del envío que el formulario de puja recibe del dashboard. */
export type PujarFleteShipmentContext = {
  shipmentId?: string;
  code?: string;
  origin?: string;
  destination?: string;
  weight?: string;
  description?: string;
  declaredValue?: string;
  currency?: string;
  distanceKm?: string | number | null;
  deliveryAt?: string | null;
};

export type PujarFleteSubmitPayload = {
  shipmentId: string;
  monto: number;
  moneda: string;
  tiempoEntrega: string;
  nota: string;
  servicios: string[];
};

export type PujarFletePageProps = {
  embedded?: boolean;
  shipment?: PujarFleteShipmentContext;
  onSubmit?: (payload: PujarFleteSubmitPayload) => Promise<void>;
};

export type PujarFleteServiceId = 'insurance' | 'gpsTracking' | 'expressDelivery';

export type PujarFleteServices = Record<PujarFleteServiceId, boolean>;

export type DeliveryParts = {
  dateValue: string;
  dateText: string;
  hour: string;
  minute: string;
  meridiem: string;
  meridiemValue: 'am' | 'pm';
};

export type DeliveryCountdown = {
  visible: boolean;
  text: string;
  tone: 'normal' | 'urgent' | 'expired';
};
