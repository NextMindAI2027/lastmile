import type { QrScanHistoryEntry } from '../../../models/domain.model';

export interface QRRecogidaViewModel {
  readonly page: 'qrrecogida';
  scanHistory: QrScanHistoryEntry[];
  flashEnabled: boolean;
}
