import type { AuthSession, DeliveryValidationDto, MyBid, VisibleShipment } from '../../../services/auth';
import {
  getAvailableShipments,
  getMyBids,
  getVisibleShipments,
  saveDeliveryValidation,
} from '../../../services/auth';
import type { DashBoardTransportistaViewModel } from '../models/dashboardtransportista.model';

export const dashboardtransportistaService = {
  getPage(): Pick<DashBoardTransportistaViewModel, 'page'> {
    return { page: 'dashboardtransportista' };
  },
  getAvailable(session: AuthSession): Promise<VisibleShipment[]> {
    return getAvailableShipments(session);
  },
  getMyBids(session: AuthSession): Promise<MyBid[]> {
    return getMyBids(session);
  },
  getVisible(session: AuthSession): Promise<VisibleShipment[]> {
    return getVisibleShipments(session);
  },
  getVisibleShipment(session: AuthSession, shipmentId: string): Promise<VisibleShipment[]> {
    return getVisibleShipments(session, undefined, undefined, undefined, shipmentId, true);
  },
  saveDeliveryValidation(session: AuthSession, shipmentId: string, comment: string): Promise<DeliveryValidationDto> {
    return saveDeliveryValidation(session, shipmentId, comment);
  },
};
