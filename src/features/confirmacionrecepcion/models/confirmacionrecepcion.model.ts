import type { DeliveryChecklist, DeliveryReceiptFormData } from '../../../models/domain.model';

export interface ConfirmacionRecepcionViewModel extends DeliveryReceiptFormData {
  readonly page: 'confirmacionrecepcion';
}

export interface ReceptionContext {
  shipmentId?: string;
  shipmentIds?: string[];
  routeId?: string;
  recipientId?: string;
  code?: string;
  origin?: string;
  destination?: string;
  weight?: string;
  recipientName?: string;
  carrierName?: string;
  deliveredAt?: string;
}

export type ReceptionChecklistKey = keyof DeliveryChecklist;
export type ReceptionToastType = 'success' | 'info' | 'warning' | 'error';

export interface ReceptionToast {
  message: string;
  type: ReceptionToastType;
}
