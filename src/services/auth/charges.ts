import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface AdminChargeSettlementItem {
  id: string;
  tariff_id: string;
  tariff_name: string;
  tariff_type: string;
  tariff_value: string;
  applied_amount: string;
  currency: string;
}

export interface AdminVasUsage {
  id: string;
  sequence: number;
  reference_id?: string | null;
  free_limit: number;
  billable: boolean;
  charged: boolean;
  tariff_name?: string | null;
  amount: string;
  currency: string;
  occurred_at: string;
  settlement_id?: string | null;
  is_current: boolean;
}

export interface AdminVasSettlementDetail {
  service: string;
  service_label: string;
  total_label: string;
  additional_label: string;
  total_usages: number;
  additional_usages: number;
  free_usages: number;
  free_limit: number;
  current_sequence?: number | null;
  tariff_name: string;
  tariff_type: string;
  tariff_value: string;
  applied_amount: string;
  currency: string;
  usages: AdminVasUsage[];
}

export interface AdminChargeSettlement {
  id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  user_email?: string | null;
  charge_kind: string;
  vas_service?: string | null;
  payment_timing: string;
  event: string;
  freight_amount: string;
  freight_currency: string;
  total_amount: string;
  currency: string;
  status: string;
  account_status: string;
  settled_at: string;
  items: AdminChargeSettlementItem[];
  vas_detail?: AdminVasSettlementDetail | null;
}

export interface AdminChargeActorSummary {
  user_id: string;
  user_name: string;
  user_role: string;
  user_email?: string | null;
  settlement_count: number;
  total_charged: string;
  currency: string;
}

export interface AdminChargeShipmentSummary {
  shipment_id: string;
  code: string;
  status: string;
  origin: string;
  destination: string;
  description: string;
  freight_amount: string | null;
  freight_currency: string;
  sender_name: string;
  sender_email?: string | null;
  recipient_name?: string | null;
  recipient_email?: string | null;
  carrier_name?: string | null;
  carrier_email?: string | null;
  settlement_count: number;
  total_charged: string;
  currency: string;
  last_settled_at: string;
  created_at: string;
  charged_users?: AdminChargeActorSummary[];
}

export interface AdminChargeShipmentDetail extends AdminChargeShipmentSummary {
  accepted_value?: string | null;
  payment_timing?: string | null;
  payment_method?: string | null;
  payment_provider?: string | null;
  pickup_at?: string | null;
  delivered_at?: string | null;
  suggested_delivery_at?: string | null;
  settlements: AdminChargeSettlement[];
}

export interface AccountStatementSendResult {
  sent: boolean;
  settlement_id: string;
  shipment_id: string;
  shipment_code: string;
  recipient: string;
  actor_name: string;
  statement_number: string;
  amount: string;
  currency: string;
  sent_at: string;
  message_id?: string | null;
}

export interface UserAccountStatementSendResult {
  sent: boolean;
  user_id: string;
  account_id: string;
  recipient: string;
  actor_name: string;
  statement_number: string;
  billed_total: string;
  collected_total: string;
  outstanding_total: string;
  currency: string;
  settlement_count: number;
  sent_at: string;
  message_id?: string | null;
}

export interface CommissionCollection {
  id: string;
  account_id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  user_email?: string | null;
  amount: string;
  currency: string;
  method: string;
  reference?: string | null;
  note?: string | null;
  collected_at: string;
  created_by?: string | null;
  created_at: string;
}

export interface FinanceAgingBucket {
  key: string;
  label: string;
  amount: string;
  share: string;
}

export interface FinanceKindBreakdown {
  key: string;
  label: string;
  total: string;
  settlement_count: number;
  share: string;
}

export interface FinanceTariffBreakdown {
  tariff_name: string;
  tariff_type: string;
  applied_total: string;
  item_count: number;
  share: string;
}

export interface FinanceRoleBreakdown {
  role: string;
  label: string;
  billed_total: string;
  collected_total: string;
  outstanding_total: string;
  collection_rate: string;
  account_count: number;
}

export interface FinanceAccountSummary {
  account_id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  user_email?: string | null;
  account_status: string;
  currency: string;
  billed_total: string;
  collected_total: string;
  outstanding_total: string;
  collection_rate: string;
  portfolio_level: string;
  settlement_count: number;
  last_settlement_at?: string | null;
  last_collection_at?: string | null;
}

export interface FinanceMonthlyPoint {
  month: string;
  billed_total: string;
  collected_total: string;
}

export interface AdminFinanceDashboard {
  generated_at: string;
  currency: string;
  billed_total: string;
  collected_total: string;
  outstanding_total: string;
  collection_rate: string;
  portfolio_level: string;
  overdue_total: string;
  freight_total: string;
  vas_total: string;
  freight_settlement_count: number;
  vas_settlement_count: number;
  collections_count: number;
  accounts_with_debt: number;
  accounts_count: number;
  aging: FinanceAgingBucket[];
  by_kind: FinanceKindBreakdown[];
  by_tariff: FinanceTariffBreakdown[];
  by_role: FinanceRoleBreakdown[];
  accounts: FinanceAccountSummary[];
  recent_collections: CommissionCollection[];
  monthly: FinanceMonthlyPoint[];
}

export interface CommissionCollectionCreateInput {
  amount: number;
  method: 'efectivo' | 'transferencia' | 'consignacion' | 'otro';
  reference?: string | null;
  note?: string | null;
  collected_at?: string | null;
}

export async function getAdminChargeShipments(
  session: AuthSession,
  query = '',
  limit = 100,
): Promise<AdminChargeShipmentSummary[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('query', query.trim());
  params.set('limit', String(limit));
  const response = await apiFetch(`${API_BASE_URL}/admin/commissions/shipments?${params.toString()}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminChargeShipmentSummary[];
}

export async function getAdminChargeShipmentDetail(
  session: AuthSession,
  shipmentId: string,
): Promise<AdminChargeShipmentDetail> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/shipments/${encodeURIComponent(shipmentId)}`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminChargeShipmentDetail;
}

export async function sendAdminAccountStatement(
  session: AuthSession,
  settlementId: string,
): Promise<AccountStatementSendResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/settlements/${encodeURIComponent(settlementId)}/account-statement`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AccountStatementSendResult;
}

export async function sendAdminUserAccountStatement(
  session: AuthSession,
  userId: string,
): Promise<UserAccountStatementSendResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/users/${encodeURIComponent(userId)}/account-statement`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as UserAccountStatementSendResult;
}

export async function getAdminFinanceDashboard(
  session: AuthSession,
): Promise<AdminFinanceDashboard> {
  const response = await apiFetch(`${API_BASE_URL}/admin/commissions/finance-dashboard`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminFinanceDashboard;
}

export async function createAdminCommissionCollection(
  session: AuthSession,
  accountId: string,
  input: CommissionCollectionCreateInput,
): Promise<CommissionCollection> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/accounts/${encodeURIComponent(accountId)}/collections`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CommissionCollection;
}
