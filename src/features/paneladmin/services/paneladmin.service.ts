import {
  getAdminEvents,
  getAdminNodes,
  getAdminSummary,
  getAdminUser,
  getAdminUsers,
  getVisibleShipments,
  type AdminEvent,
  type AdminNode,
  type AdminSummary,
  type AdminUser,
  type AuthSession,
  type VisibleShipment,
} from '../../../services/auth';
import type { PanelAdminViewModel } from '../models/paneladmin.model';

export const paneladminService = {
  getPage(): Pick<PanelAdminViewModel, 'page'> {
    return { page: 'paneladmin' };
  },
  getSummary(session: AuthSession, days: number): Promise<AdminSummary> {
    return getAdminSummary(session, days);
  },
  getUsers(session: AuthSession, query = ''): Promise<AdminUser[]> {
    return getAdminUsers(session, query);
  },
  getUser(session: AuthSession, userId: string): Promise<AdminUser> {
    return getAdminUser(session, userId);
  },
  getPackages(session: AuthSession): Promise<VisibleShipment[]> {
    // Los envíos creados por cuentas de prueba se ocultan del panel, sin borrarlos.
    return getVisibleShipments(session, undefined, undefined, undefined, undefined, false, true);
  },
  getEvents(session: AuthSession): Promise<AdminEvent[]> {
    return getAdminEvents(session, 50);
  },
  getNodes(session: AuthSession): Promise<AdminNode[]> {
    return getAdminNodes(session, 100);
  },
};
