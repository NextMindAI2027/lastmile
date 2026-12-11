import type { EntityId, ShipmentQrCode } from '../../../models/domain.model';

export interface QRAsignacionViewModel extends ShipmentQrCode {
  readonly page: 'qrasignacion';
  carrierId: EntityId;
}
