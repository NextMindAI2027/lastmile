import {
  createAdminCommissionCollection,
  createAdminUser,
  deactivateAdminUser,
  getAdminAlarmGeofenceDiagnostic,
  getAdminBlockedCarriers,
  getAdminChargeShipmentDetail,
  getAdminChargeShipments,
  getAdminEvents,
  getAdminFinanceDashboard,
  getAdminNodes,
  getAdminProfiles,
  getAdminSummary,
  getAdminSystemAlarms,
  getAdminUser,
  getAdminUsers,
  getAdminVersionHistory,
  getVisibleShipments,
  sendAdminAccountStatement,
  sendAdminUserAccountStatement,
  unblockAdminCarrier,
  updateAdminUser,
  type AccountStatementSendResult,
  type AdminChargeShipmentDetail,
  type AdminChargeShipmentSummary,
  type AdminEvent,
  type AdminFinanceDashboard,
  type AdminGeofenceDiagnostic,
  type AdminNode,
  type AdminProfile,
  type AdminSummary,
  type AdminSystemAlarm,
  type AdminUser,
  type AdminUserCreateInput,
  type AdminUserUpdateInput,
  type AdminVersionHistoryItem,
  type AuthSession,
  type CommissionCollection,
  type CommissionCollectionCreateInput,
  type UserAccountStatementSendResult,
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
  createUser(session: AuthSession, input: AdminUserCreateInput): Promise<AdminUser> {
    return createAdminUser(session, input);
  },
  updateUser(session: AuthSession, userId: string, input: AdminUserUpdateInput): Promise<AdminUser> {
    return updateAdminUser(session, userId, input);
  },
  deactivateUser(session: AuthSession, userId: string): Promise<void> {
    return deactivateAdminUser(session, userId);
  },
  getBlockedCarriers(session: AuthSession): Promise<AdminUser[]> {
    return getAdminBlockedCarriers(session);
  },
  unblockCarrier(session: AuthSession, userId: string): Promise<AdminUser> {
    return unblockAdminCarrier(session, userId);
  },
  getProfiles(): Promise<AdminProfile[]> {
    return getAdminProfiles();
  },
  getPackages(session: AuthSession): Promise<VisibleShipment[]> {
    // Los envíos creados por cuentas de prueba se ocultan del panel, sin borrarlos.
    return getVisibleShipments(session, undefined, undefined, undefined, undefined, false, true);
  },
  getEvents(session: AuthSession): Promise<AdminEvent[]> {
    return getAdminEvents(session, 50);
  },
  getVersionHistory(session: AuthSession): Promise<AdminVersionHistoryItem[]> {
    return getAdminVersionHistory(session, 100);
  },
  getSystemAlarms(session: AuthSession): Promise<AdminSystemAlarm[]> {
    return getAdminSystemAlarms(session, 100);
  },
  getAlarmGeofenceDiagnostic(
    session: AuthSession,
    alarmId: string,
  ): Promise<AdminGeofenceDiagnostic> {
    return getAdminAlarmGeofenceDiagnostic(session, alarmId);
  },
  getNodes(session: AuthSession): Promise<AdminNode[]> {
    return getAdminNodes(session, 100);
  },
  getChargeShipments(session: AuthSession, query = ''): Promise<AdminChargeShipmentSummary[]> {
    return getAdminChargeShipments(session, query, 200);
  },
  getChargeShipmentDetail(
    session: AuthSession,
    shipmentId: string,
  ): Promise<AdminChargeShipmentDetail> {
    return getAdminChargeShipmentDetail(session, shipmentId);
  },
  sendAccountStatement(
    session: AuthSession,
    settlementId: string,
  ): Promise<AccountStatementSendResult> {
    return sendAdminAccountStatement(session, settlementId);
  },
  sendUserAccountStatement(
    session: AuthSession,
    userId: string,
  ): Promise<UserAccountStatementSendResult> {
    return sendAdminUserAccountStatement(session, userId);
  },
  getFinanceDashboard(session: AuthSession): Promise<AdminFinanceDashboard> {
    return getAdminFinanceDashboard(session);
  },
  createCommissionCollection(
    session: AuthSession,
    accountId: string,
    input: CommissionCollectionCreateInput,
  ): Promise<CommissionCollection> {
    return createAdminCommissionCollection(session, accountId, input);
  },
};
