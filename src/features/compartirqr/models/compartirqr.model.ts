import type { ShipmentQrCode } from '../../../models/domain.model';

export interface CompartirQRViewModel extends ShipmentQrCode {
  readonly page: 'compartirqr';
}
