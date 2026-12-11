import type { ShipmentQrCode } from '../../../models/domain.model';

export interface QRGeneradoViewModel extends ShipmentQrCode {
  readonly page: 'qrgenerado';
}
