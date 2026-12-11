import type { QrScanHistoryEntry } from '../../../models/domain.model';

export interface GetInfoQRViewModel {
  readonly page: 'getinfoqr';
  scanResult?: QrScanHistoryEntry;
  cameraActive: boolean;
}
