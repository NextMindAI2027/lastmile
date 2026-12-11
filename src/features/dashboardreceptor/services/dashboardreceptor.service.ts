import type { AuthSession, VisibleShipment } from '../../../services/auth';
import { getVisibleShipments } from '../../../services/auth';
import type { DashBoardReceptorViewModel } from '../models/dashboardreceptor.model';

export const dashboardreceptorService = {
  getPage(): Pick<DashBoardReceptorViewModel, 'page'> {
    return { page: 'dashboardreceptor' };
  },
  /** Envíos visibles para la sesión; la página filtra los asignados al receptor. */
  getVisible(session: AuthSession): Promise<VisibleShipment[]> {
    return getVisibleShipments(session);
  },
};
