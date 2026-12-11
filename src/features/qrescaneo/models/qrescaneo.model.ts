import type { QrScanHistoryEntry } from '../../../models/domain.model';

export interface QREscaneoViewModel {
  readonly page: 'qrescaneo';
  scanHistory: QrScanHistoryEntry[];
  flashEnabled: boolean;
}
