import type { AuthSession, ShipmentStatusHistoryItem, VisibleShipment } from '../../../services/auth';
import { closeShipment, getShipmentTimeline, getVisibleShipments } from '../../../services/auth';
import type { TimeLineViewModel } from '../models/timeline.model';

export const timelineService = {
  getPage(): Pick<TimeLineViewModel, 'page'> {
    return { page: 'timeline' };
  },
  /** Envío visible para la sesión, incluyendo cerrados, usado en la ruta independiente. */
  async loadShipment(session: AuthSession, shipmentId: string): Promise<VisibleShipment | null> {
    const rows = await getVisibleShipments(session, undefined, undefined, undefined, shipmentId, true);
    return (Array.isArray(rows) ? rows : []).find(row => String(row.id) === String(shipmentId)) ?? null;
  },
  loadEvents(session: AuthSession, shipmentId: string): Promise<ShipmentStatusHistoryItem[]> {
    return getShipmentTimeline(session, shipmentId);
  },
  close(session: AuthSession, shipmentId: string): Promise<VisibleShipment> {
    return closeShipment(session, shipmentId);
  },
};
