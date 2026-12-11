import type { AuthSession, ShipmentBidSummaryDto } from '../../../services/auth';
import { getShipmentBidSummary } from '../../../services/auth';
import type { PujarFleteViewModel } from '../models/pujarflete.model';

export const pujarfleteService = {
  getPage(): Pick<PujarFleteViewModel, 'page'> {
    return { page: 'pujarflete' };
  },
  getBidSummary(session: AuthSession, shipmentId: string): Promise<ShipmentBidSummaryDto> {
    return getShipmentBidSummary(session, shipmentId);
  },
};
